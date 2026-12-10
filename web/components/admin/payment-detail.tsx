"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  CreditCard,
  Pencil,
  RefreshCcw,
  RotateCcw,
  Route,
  Ticket,
  UserRound,
} from "lucide-react";

import {
  ActivityTimeline,
  DetailList,
  DetailShell,
  Notice,
  RecordHeader,
  RelatedLink,
  SectionCard,
  selectClass,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Payment={id:string;publicId:string;amountCents:number;amount:string;method:string;status:string;createdAt:string};
type Booking={id:string;databaseId:string};
type Passenger={id:string;name:string;email:string};
type Trip={id:string;route:string};
type Activity={id:string;title:string;detail:string;time:string};

function variant(v:string){const s=v.toLowerCase();if(s.includes("settled")||s.includes("paid"))return "success" as const;if(s.includes("pending"))return "warning" as const;if(s.includes("refund")||s.includes("failed"))return "destructive" as const;return "secondary" as const;}

export function PaymentDetail({initialPayment,booking,passenger,trip,activity}:{initialPayment:Payment;booking:Booking;passenger:Passenger;trip:Trip;activity:Activity[]}) {
 const router=useRouter(); const [payment,setPayment]=useState(initialPayment); const [editOpen,setEditOpen]=useState(false); const [saving,setSaving]=useState(false); const [message,setMessage]=useState<string|null>(null);
 async function patch(update:Record<string,unknown>){setSaving(true);setMessage(null);try{const r=await fetch(`/api/admin/payments/${payment.publicId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(update)});const p=await r.json().catch(()=>null);if(!r.ok){setMessage(p?.error??"Unable to update payment");return false;}setPayment(c=>({...c,...update,status:String(update.status??c.status),method:String(update.method??c.method)} as Payment));router.refresh();return true;}finally{setSaving(false);}}
 async function save(fd:FormData){const ok=await patch({amount:Number(fd.get("amount")),method:String(fd.get("method")||""),status:String(fd.get("status")||"")});if(ok){setEditOpen(false);setMessage("Payment updated.");}}

 const created = new Date(payment.createdAt).toLocaleString("en-ZA");

 return (
  <DetailShell section="Payments" record={payment.publicId} width="narrow">
   {message ? <Notice className="mb-5">{message}</Notice> : null}

   <RecordHeader
    eyebrowIcon={Banknote}
    eyebrow="Payment record"
    title={payment.publicId}
    badges={<Badge variant={variant(payment.status)}>{payment.status}</Badge>}
    meta={<span>{payment.amount} · {passenger.name}</span>}
    actions={
     <>
      <Button variant="outline" onClick={()=>setEditOpen(true)}><Pencil/>Edit</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Pending"})}><RefreshCcw/>Pending</Button>
      <Button onClick={()=>void patch({status:"Settled"})}><CheckCircle2/>Settle</Button>
      <Button variant="destructive" onClick={()=>void patch({status:"Refunded"})}><RotateCcw/>Refund</Button>
     </>
    }
   />

   <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)]">
    <div className="min-w-0 space-y-6">
     <SectionCard title="Payment details" description="Settlement and transaction information.">
      <div className="flex items-center gap-4 border-b border-divider px-5 py-6 sm:px-6">
       <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive"><Banknote className="size-5"/></span>
       <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">Amount</p>
        <p className="font-display tabular mt-1.5 text-[44px] text-body sm:text-[52px]">{payment.amount}</p>
       </div>
      </div>
      <DetailList
       columns={3}
       items={[
        {label:"Method",value:payment.method,icon:CreditCard},
        {label:"Status",value:payment.status,icon:CircleDot},
        {label:"Created",value:created,icon:CalendarClock},
       ]}
      />
     </SectionCard>

     <SectionCard title="Related records" description="Trace this payment back to its customer and journey.">
      <div className="grid gap-3 px-5 py-5 sm:grid-cols-3 sm:px-6">
       <RelatedLink stacked href={`/admin/bookings/${booking.id}`} icon={Ticket} label="Booking" title={booking.id} />
       <RelatedLink stacked href={`/admin/passengers/${passenger.id}`} icon={UserRound} label="Passenger" title={passenger.name} />
       <RelatedLink stacked href={`/admin/trips/${trip.id}`} icon={Route} label="Trip" title={trip.route} />
      </div>
     </SectionCard>
    </div>

    <SectionCard title="Activity" description="Payment audit history." className="self-start">
     <ActivityTimeline items={activity} empty="No activity yet." />
    </SectionCard>
   </div>

   <Dialog open={editOpen} onOpenChange={setEditOpen}>
    <DialogContent>
     <DialogHeader>
      <DialogTitle>Edit payment</DialogTitle>
      <DialogDescription>Update amount, method or reconciliation status.</DialogDescription>
     </DialogHeader>
     <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
      <div className="space-y-4 px-6 py-5">
       <Field label="Amount" id="pay-amount"><Input id="pay-amount" name="amount" type="number" min="0" step="1" defaultValue={payment.amountCents/100} required/></Field>
       <Field label="Method" id="pay-method">
        <select id="pay-method" name="method" defaultValue={payment.method} className={selectClass}>
         <option>Card</option>
         <option>Instant EFT</option>
         <option>Cash</option>
         <option>Bank transfer</option>
        </select>
       </Field>
       <Field label="Status" id="pay-status">
        <select id="pay-status" name="status" defaultValue={payment.status} className={selectClass}>
         <option>Pending</option>
         <option>Settled</option>
         <option>Refunded</option>
         <option>Failed</option>
        </select>
       </Field>
      </div>
      <DialogFooter>
       <Button type="button" variant="outline" onClick={()=>setEditOpen(false)}>Cancel</Button>
       <Button type="submit" disabled={saving}>{saving?"Saving...":"Save changes"}</Button>
      </DialogFooter>
     </form>
    </DialogContent>
   </Dialog>
  </DetailShell>
 );
}
function Field({label,id,children}:{label:string;id:string;children:React.ReactNode}){return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>}
