"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Armchair,
  Banknote,
  CheckCircle2,
  CircleDot,
  CreditCard,
  Pencil,
  RefreshCcw,
  Route,
  Ticket,
  UserRound,
  XCircle,
} from "lucide-react";

import {
  ActivityTimeline,
  DetailList,
  DetailShell,
  EmptyState,
  MetaItem,
  Notice,
  RecordHeader,
  RelatedLink,
  SectionCard,
  selectClass,
  tableLink,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Booking={id:string;publicId:string;seats:number;amountCents:number;amount:string;paymentStatus:string;status:string;createdAt:string;updatedAt:string};
type Passenger={id:string;name:string;email:string};
type Trip={id:string;databaseId:string;route:string;departure:string;driver:string};
type Payment={ref:string;amount:string;method:string;status:string;created:string};
type Activity={id:string;title:string;detail:string;time:string};

function variant(v:string){const s=v.toLowerCase();if(s.includes("paid")||s.includes("settled")||s.includes("confirmed")||s.includes("completed"))return "success" as const;if(s.includes("pending")||s.includes("awaiting"))return "warning" as const;if(s.includes("cancel")||s.includes("refund")||s.includes("failed"))return "destructive" as const;return "secondary" as const;}

export function BookingDetail({initialBooking,passenger,trip,payments,activity}:{initialBooking:Booking;passenger:Passenger;trip:Trip;payments:Payment[];activity:Activity[]}) {
 const router=useRouter(); const [booking,setBooking]=useState(initialBooking); const [editOpen,setEditOpen]=useState(false); const [saving,setSaving]=useState(false); const [message,setMessage]=useState<string|null>(null);
 async function patch(update:Record<string,unknown>){setSaving(true);setMessage(null);try{const r=await fetch(`/api/admin/bookings/${booking.publicId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(update)});const p=await r.json().catch(()=>null);if(!r.ok){setMessage(p?.error??"Unable to update booking");return false;}setBooking(c=>({...c,...update,status:String(update.status??c.status),paymentStatus:String(update.paymentStatus??c.paymentStatus),updatedAt:new Date().toISOString()} as Booking));router.refresh();return true;}finally{setSaving(false);}}
 async function save(fd:FormData){const ok=await patch({seats:Number(fd.get("seats")),amount:Number(fd.get("amount")),status:String(fd.get("status")||"")});if(ok){setEditOpen(false);setMessage("Booking updated.");}}
 return (
  <DetailShell section="Bookings" record={booking.publicId}>
   {message ? <Notice className="mb-5">{message}</Notice> : null}

   <RecordHeader
    eyebrowIcon={Ticket}
    eyebrow="Booking"
    title={booking.publicId}
    badges={
     <>
      <Badge variant={variant(booking.status)}>{booking.status}</Badge>
      <Badge variant={variant(booking.paymentStatus)}>{booking.paymentStatus}</Badge>
     </>
    }
    meta={<MetaItem icon={Route}>{trip.route} · {passenger.name}</MetaItem>}
    actions={
     <>
      <Button variant="outline" onClick={()=>setEditOpen(true)}><Pencil/>Edit</Button>
      <Button onClick={()=>void patch({status:"Confirmed"})}><CheckCircle2/>Confirm booking</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Completed"})}>Complete</Button>
      <Button variant="destructive" onClick={()=>void patch({status:"Cancelled"})}><XCircle/>Cancel</Button>
     </>
    }
   />

   <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,.7fr)]">
    <div className="min-w-0 space-y-6">
     <SectionCard title="Booking details" description="Reservation, payment and linked customer information.">
      <DetailList
       columns={3}
       items={[
        {label:"Passenger",value:passenger.name,icon:UserRound},
        {label:"Trip",value:trip.route,icon:Route},
        {label:"Seats",value:String(booking.seats),icon:Armchair},
        {label:"Amount",value:booking.amount,icon:Banknote},
        {label:"Payment",value:booking.paymentStatus,icon:CreditCard},
        {label:"Status",value:booking.status,icon:CircleDot},
       ]}
      />
     </SectionCard>

     <SectionCard title="Related records" description="Navigate to the passenger or trip behind this booking.">
      <div className="grid gap-3 px-5 py-5 sm:grid-cols-2 sm:px-6">
       <RelatedLink href={`/admin/passengers/${passenger.id}`} icon={UserRound} title={passenger.name} detail={passenger.email} />
       <RelatedLink href={`/admin/trips/${trip.id}`} icon={Route} title={trip.route} detail={trip.departure} />
      </div>
     </SectionCard>

     <SectionCard title="Payments" description={`${payments.length} payments linked to this booking.`}>
      {payments.length ? (
       <Table>
        <TableHeader>
         <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5 sm:pl-6">Reference</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead>Method</TableHead>
          <TableHead className="pr-5 sm:pr-6">Status</TableHead>
         </TableRow>
        </TableHeader>
        <TableBody>
         {payments.map(p=>(
          <TableRow key={p.ref}>
           <TableCell className="pl-5 sm:pl-6"><Link className={tableLink} href={`/admin/payments/${p.ref}`}>{p.ref}</Link></TableCell>
           <TableCell className="tabular font-bold text-body">{p.amount}</TableCell>
           <TableCell className="whitespace-nowrap">{p.method}</TableCell>
           <TableCell className="pr-5 sm:pr-6"><Badge variant={variant(p.status)}>{p.status}</Badge></TableCell>
          </TableRow>
         ))}
        </TableBody>
       </Table>
      ) : <EmptyState>No related records.</EmptyState>}
     </SectionCard>
    </div>

    <div className="min-w-0 space-y-6">
     <SectionCard title="Activity" description="Booking audit history.">
      <ActivityTimeline items={activity} empty="No activity yet." />
     </SectionCard>
     <SectionCard title="Lifecycle" description="Use status changes instead of deleting booking history.">
      <div className="grid gap-2 px-5 py-5 sm:px-6">
       <Button variant="outline" className="justify-start" onClick={()=>void patch({status:"Awaiting payment"})}><RefreshCcw/>Awaiting payment</Button>
       {payments[0] ? <Button variant="outline" className="justify-start" render={<Link href={`/admin/payments/${payments[0].ref}`} />}><CreditCard/>Open payment</Button> : null}
      </div>
     </SectionCard>
    </div>
   </div>

   <Dialog open={editOpen} onOpenChange={setEditOpen}>
    <DialogContent>
     <DialogHeader>
      <DialogTitle>Edit booking</DialogTitle>
      <DialogDescription>Update seat count, amount and lifecycle status.</DialogDescription>
     </DialogHeader>
     <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
      <div className="space-y-4 px-6 py-5">
       <Field label="Seats" id="b-seats"><Input id="b-seats" name="seats" type="number" min="1" max="8" defaultValue={booking.seats} required/></Field>
       <Field label="Amount" id="b-amount"><Input id="b-amount" name="amount" type="number" min="0" step="1" defaultValue={booking.amountCents/100} required/></Field>
       <div className="rounded-2xl bg-canvas p-4">
        <div className="text-xs font-semibold text-muted">Payment status</div>
        <div className="mt-1 text-sm font-bold text-body">{booking.paymentStatus}</div>
        <div className="mt-1 text-xs text-muted">Update this from the linked Payment record.</div>
       </div>
       <Field label="Booking status" id="b-status">
        <select id="b-status" name="status" defaultValue={booking.status} className={selectClass}>
         <option>Awaiting payment</option>
         <option>Confirmed</option>
         <option>Completed</option>
         <option>Cancelled</option>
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
