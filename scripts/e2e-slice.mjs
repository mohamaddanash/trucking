// End-to-end check of the v1 slice against a running server: trip -> invoice -> paid.
// Needs an EMPTY migrated database (psql on PATH) and the app running on it:
//   DATABASE_URL=... npm run build && DATABASE_URL=... PORT=3100 npm start
//   DATABASE_URL=... node scripts/e2e-slice.mjs
const BASE = process.env.BASE ?? "http://localhost:3100/api";
let failures = 0, passes = 0;
const ok = (cond, label, extra) => { if (cond) { passes++; console.log("  PASS", label); } else { failures++; console.log("  FAIL", label, extra !== undefined ? JSON.stringify(extra) : ""); } };
let USER = null;
async function call(method, path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method, headers: { "content-type": "application/json", ...(USER && { "x-user-id": String(USER) }), ...headers },
    body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}
const sql = (await import("node:child_process")).execSync;
// seeds vehicles/drivers straight into the DB (no routes for them yet)
const psql = (q) => sql(`psql "${process.env.DATABASE_URL}" -qtAc "${q}"`).toString().trim();

console.log("users");
let r = await call("POST", "/users", { name: "Sami Owner", username: "sami", password: "secret123", role: "owner" });
ok(r.status === 201 && r.body.user?.id, "create user 201", r);
ok(r.body.user && !("password_hash" in r.body.user), "response has no password_hash");
USER = r.body.user.id;
const hash = psql(`select password_hash from users where id=${USER}`);
ok(hash.startsWith("$2") && hash !== "secret123", "password stored as bcrypt hash", hash);
r = await call("POST", "/users", { name: "Sami Two", username: "sami", password: "secret123", role: "owner" });
ok(r.status === 409, "duplicate username 409", r);

console.log("partners");
r = await call("POST", "/partners", { name: "Port Agent", type: "clearance", phone: "+96171000000" });
ok(r.status === 201 && r.body.partner?.id, "create partner 201", r);
r = await call("POST", "/partners", { name: "x", type: "nope", phone: "1" });
ok(r.status === 400, "invalid partner 400", r);
r = await call("POST", "/partners", "{not json");
ok(r.status === 400, "bad JSON partner 400 (no hang)", r);

console.log("setup");
r = await call("POST", "/clients", { name: "Acme Foods", phone: "71123456x", address: "Beirut port", notes: "main client" });
ok(r.status === 201, "create client", r);
const clientId = r.body.client.id;
const otherClient = (await call("POST", "/clients", { name: "Other Co", phone: "71999999x", address: "Tripoli", notes: "other" })).body.client.id;
const now = "now()";
const truck = psql(`insert into vehicles (plate,type,capacity_tons,year,created_at) values ('T-1','truck',20,2020,${now}) returning id`);
const truck2 = psql(`insert into vehicles (plate,type,capacity_tons,year,created_at) values ('T-2','truck',20,2020,${now}) returning id`);
const trailer = psql(`insert into vehicles (plate,type,capacity_tons,year,created_at) values ('TR-1','trailer',30,2020,${now}) returning id`);
const trailer2 = psql(`insert into vehicles (plate,type,capacity_tons,year,created_at) values ('TR-2','trailer',30,2020,${now}) returning id`);
const broken = psql(`insert into vehicles (plate,type,capacity_tons,year,status,created_at) values ('T-X','truck',20,2020,'in_maintenance',${now}) returning id`);
const driver = psql(`insert into drivers (name,phone,license_number,license_category,license_expiry,created_at) values ('Ali','71000001','L1','C','2030-01-01',${now}) returning id`);
const driver2 = psql(`insert into drivers (name,phone,license_number,license_category,license_expiry,created_at) values ('Omar','71000002','L2','C','2030-01-01',${now}) returning id`);
const expired = psql(`insert into drivers (name,phone,license_number,license_category,license_expiry,created_at) values ('Old','71000003','L3','C','2020-01-01',${now}) returning id`);
const n = (x) => Number(x);

console.log("trips: create / validation");
const tripBody = { client_id: clientId, loading_place: "Beirut", discharge_place: "Zahle", cargo: "Flour", expected_start_date: "2026-12-10", expected_delivery_date: "2026-12-12", agreed_price: "1250.00" };
r = await call("POST", "/trips", tripBody, { "x-user-id": "" });
ok(r.status === 401, "create without user 401", r);
r = await call("POST", "/trips", { ...tripBody, expected_delivery_date: "2026-12-01" });
ok(r.status === 400, "delivery before start 400", r);
r = await call("POST", "/trips", { ...tripBody, agreed_price: "0.00" });
ok(r.status === 400, "price 0 -> 400", r);
r = await call("POST", "/trips", tripBody);
ok(r.status === 201 && r.body.status === "planned", "create trip 201 planned", r);
const tripA = r.body.id;
r = await call("POST", "/trips", { ...tripBody, expected_start_date: "2026-12-11", expected_delivery_date: "2026-12-13" });
const tripB = r.body.id;
r = await call("GET", `/trips/${tripA}`);
ok(r.status === 200 && r.body.agreed_price === "1250.00" && r.body.is_invoiced === false, "get trip", r);
r = await call("GET", `/trips/999999`);
ok(r.status === 404 && r.body.error?.code === "NOT_FOUND", "unknown trip 404", r);
r = await call("GET", `/trips?status=planned&page_size=1`);
ok(r.status === 200 && r.body.total === 2 && r.body.data.length === 1, "list trips with filter + paging", r.body.total);

console.log("trips: assign + busy rules");
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(broken), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 409 && r.body.error?.code === "VEHICLE_NOT_ACTIVE", "inactive truck 409", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(trailer), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 409 && r.body.error?.code === "WRONG_VEHICLE_TYPE", "trailer as truck 409", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(expired) });
ok(r.status === 409 && r.body.error?.code === "LICENSE_EXPIRED", "expired license 409", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 200 && r.body.status === "assigned", "assign trip A", r);
r = await call("POST", `/trips/${tripB}/assign`, { truck_id: n(truck), trailer_id: n(trailer2), driver_id: n(driver2) });
ok(r.status === 409 && r.body.error?.code === "TRIP_OVERLAP" && r.body.error.details?.trip_id === tripA, "B overlaps A on truck (assigned uses expected dates)", r);
r = await call("POST", `/trips/${tripB}/assign`, { truck_id: n(truck2), trailer_id: n(trailer2), driver_id: n(driver2) });
ok(r.status === 200, "B with other resources ok", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(truck2), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 409 && r.body.error?.code === "TRIP_OVERLAP", "reassign A onto B's truck -> overlap", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 200 && r.body.status === "assigned", "reassign A to same resources ok (own trip excluded)", r);
// a later trip C for the truck, after A's expected delivery
r = await call("POST", "/trips", { ...tripBody, expected_start_date: "2026-12-20", expected_delivery_date: "2026-12-21" });
const tripC = r.body.id;
r = await call("POST", `/trips/${tripC}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 200, "C after A's expected window ok while A is assigned", r);
r = await call("POST", `/trips/${tripC}/status`, { to_status: "cancelled", cancel_reason: "client changed plan" });
ok(r.status === 200 && r.body.status === "cancelled", "cancel C", r);
r = await call("POST", "/trips", { ...tripBody, expected_start_date: "2026-12-14", expected_delivery_date: "2026-12-15" });
const tripE = r.body.id;
r = await call("POST", `/trips/${tripE}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 200, "E right after A on the same truck ok", r);
r = await call("PATCH", `/trips/${tripA}`, { expected_delivery_date: "2026-12-14" });
ok(r.status === 409 && r.body.error?.code === "TRIP_OVERLAP" && r.body.error.details?.trip_id === tripE, "PATCH dates of assigned trip re-checks overlap", r);
r = await call("PATCH", `/trips/${tripA}`, { agreed_price: "1300.00" });
ok(r.status === 200 && r.body.agreed_price === "1300.00", "PATCH price ok", r);
r = await call("PATCH", `/trips/${tripA}`, { agreed_price: "1250.00" });
r = await call("POST", `/trips/${tripE}/status`, { to_status: "cancelled", cancel_reason: "not needed" });
ok(r.status === 200, "cancel E", r);

console.log("trips: status flow");
r = await call("POST", `/trips/${tripA}/status`, { to_status: "delivered" });
ok(r.status === 409 && r.body.error?.code === "INVALID_STATUS_CHANGE", "assigned -> delivered rejected", r);
r = await call("POST", `/trips/${tripA}/status`, { to_status: "in_transit" });
ok(r.status === 200 && r.body.status === "in_transit" && r.body.actual_start_date, "assigned -> in_transit sets actual_start_date", r);
r = await call("POST", `/trips/${tripA}/assign`, { truck_id: n(truck), trailer_id: n(trailer), driver_id: n(driver) });
ok(r.status === 409 && r.body.error?.code === "INVALID_STATUS_CHANGE", "can't reassign in_transit trip", r);
// in_transit = busy from actual start with no end: a far-future trip on the same truck conflicts
r = await call("POST", "/trips", { ...tripBody, expected_start_date: "2027-06-01", expected_delivery_date: "2027-06-02" });
const tripD = r.body.id;
r = await call("POST", `/trips/${tripD}/assign`, { truck_id: n(truck), trailer_id: n(trailer2), driver_id: n(driver2) });
ok(r.status === 409 && r.body.error?.code === "TRIP_OVERLAP" && r.body.error.details?.trip_id === tripA, "in_transit trip blocks truck with no end date", r);
r = await call("PATCH", `/trips/${tripA}/odometer`, { start_odometer: 1000, end_odometer: 900 });
ok(r.status === 400 && r.body.error?.code === "ODOMETER_END_BEFORE_START", "odometer end < start 400", r);
r = await call("PATCH", `/trips/${tripA}/odometer`, { start_odometer: 1000, end_odometer: 1450 });
ok(r.status === 200 && r.body.distance_km === 450, "odometer -> distance_km", r);
r = await call("POST", `/trips/${tripA}/status`, { to_status: "delivered" });
ok(r.status === 200 && r.body.status === "delivered" && r.body.actual_delivery_date, "in_transit -> delivered", r);
r = await call("GET", `/trips/${tripA}/status-changes`);
ok(r.status === 200 && r.body.map((c) => c.to_status).join(",") === "planned,assigned,in_transit,delivered", "status history", r.body);
r = await call("POST", `/trips/${tripD}/assign`, { truck_id: n(truck), trailer_id: n(trailer2), driver_id: n(driver2) });
ok(r.status === 200, "after delivery the truck is free for a future trip", r);

console.log("invoice -> payments -> paid");
r = await call("POST", "/invoices", { client_id: clientId, trip_ids: [tripB], issue_date: "2026-12-14" });
ok(r.status === 409 && r.body.error?.code === "TRIP_NOT_DELIVERED", "can't invoice undelivered trip", r);
r = await call("POST", "/invoices", { client_id: otherClient, trip_ids: [tripA], issue_date: "2026-12-14" });
ok(r.status === 409 && r.body.error?.code === "NOT_SAME_CLIENT", "can't invoice another client's trip", r);
r = await call("POST", "/invoices", { client_id: clientId, issue_date: "2026-12-14" });
ok(r.status === 400, "empty invoice 400", r);
r = await call("POST", "/invoices", { client_id: clientId, trip_ids: [tripA], issue_date: "2026-12-14" });
ok(r.status === 201 && r.body.number === "INV-2026-0001" && r.body.total === "1250.00" && r.body.status === "unpaid" && r.body.due_date === "2027-01-13", "create invoice", r);
ok(r.body.lines?.[0]?.description?.includes("Beirut -> Zahle"), "invoice line has description", r.body.lines);
const inv = r.body.id;
r = await call("GET", `/trips/${tripA}`);
ok(r.body.is_invoiced === true, "trip shows is_invoiced", r.body);
r = await call("PATCH", `/trips/${tripA}`, { cargo: "Sugar" });
ok(r.status === 409 && r.body.error?.code === "ALREADY_INVOICED", "invoiced trip can't be edited", r);
r = await call("POST", "/invoices", { client_id: clientId, trip_ids: [tripA], issue_date: "2026-12-14" });
ok(r.status === 409 && r.body.error?.code === "ALREADY_INVOICED", "trip can't be on two invoices", r);
r = await call("POST", `/invoices/${inv}/payments`, { amount: "2000.00", payment_date: "2026-12-15", method: "cash" });
ok(r.status === 409 && r.body.error?.code === "PAYMENT_EXCEEDS_BALANCE", "overpay 409", r);
r = await call("POST", `/invoices/${inv}/payments`, { amount: "0.00", payment_date: "2026-12-15", method: "cash" });
ok(r.status === 400, "zero payment 400", r);
r = await call("POST", `/invoices/${inv}/payments`, { amount: "500.00", payment_date: "2026-12-15", method: "cash" });
ok(r.status === 201 && r.body.invoice.status === "partially_paid" && r.body.invoice.balance === "750.00", "partial payment", r);
const pay1 = r.body.payment.id;
r = await call("POST", `/invoices/${inv}/void`, { reason: "wrong client" });
ok(r.status === 409 && r.body.error?.code === "HAS_PAYMENTS", "can't void with payments", r);
r = await call("DELETE", `/payments/${pay1}`);
ok(r.status === 204, "delete wrong payment 204", r);
r = await call("GET", `/invoices/${inv}`);
ok(r.body.balance === "1250.00" && r.body.status === "unpaid", "balance restored after delete", r.body);
r = await call("POST", `/invoices/${inv}/payments`, { amount: "1000.00", payment_date: "2026-12-16", method: "transfer" });
r = await call("POST", `/invoices/${inv}/payments`, { amount: "250.00", payment_date: "2026-12-17", method: "cheque" });
ok(r.status === 201 && r.body.invoice.status === "paid" && r.body.invoice.balance === "0.00", "invoice fully paid", r);
r = await call("GET", `/invoices/${inv}/payments`);
ok(r.status === 200 && r.body.length === 2, "list payments", r.body);
r = await call("GET", `/invoices?status=paid`);
ok(r.status === 200 && r.body.total === 1, "list paid invoices", r.body);
r = await call("POST", `/invoices/${inv}/payments`, { amount: "1.00", payment_date: "2026-12-17", method: "cash" });
ok(r.status === 409 && r.body.error?.code === "PAYMENT_EXCEEDS_BALANCE", "no payment on paid invoice", r);
r = await call("GET", `/trips/export?status=delivered`);
ok(r.status === 200 && typeof r.body === "string" && r.body.split("\n").length === 2, "CSV export", r.body);

const audits = psql("select string_agg(entity_type||':'||action, ',' order by id) from audit_logs");
console.log("  audit log:", audits);
ok(audits.includes("trip:assign") && audits.includes("invoice:create") && audits.includes("payment:delete"), "audit log entries written");

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
