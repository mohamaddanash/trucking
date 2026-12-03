import { z } from "zod";
import { SavedClient } from "./client";

export const ReceiverValidationSchema = z.object({
  name: z.string().trim().min(3).max(50),
  phone: z.string().trim().min(8).max(11),
  address: z.string().trim().min(3).max(50),
  notes: z.string().trim().min(3).max(50),
});

export const ReceiverUpdateValidationSchema = z.object({
  name : z.string().trim().min(3).max(50).optional(),
  phone: z.string().trim().min(8).max(11).optional(),
  address: z.string().trim().min(3).max(50).optional(),
  notes: z.string().trim().min(3).max(50).optional()
})

export type Receiver = z.infer<typeof ReceiverValidationSchema>;
export type ReceiverUpdate = z.infer<typeof ReceiverUpdateValidationSchema>;

export type SafeReceiver ={
  id : number,
  name : string,
  phone : string,
  address : string | null,
  notes : string | null,
  converted_client_id : number | null,
  created_at : Date
};


export type ConvertResult = { 
  receiver : SafeReceiver,
  client : SavedClient
}