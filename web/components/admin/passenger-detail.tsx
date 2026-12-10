"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Mail, MapPin, Pencil, Phone, Route, Trash2, UserCheck } from "lucide-react";

import {
  ActivityTimeline,
  DetailList,
  DetailShell,
  EmptyState,
  MetaItem,
  Notice,
  RecordHeader,
  SectionCard,
  tableLink,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Passenger={id:string;name:string;email:string;phone:string;city:string;tripsCount:number;status:string;joinedAt:string;updatedAt:string;profileImageUrl:string};
type Booking={id:string;tripId:string;route:string;seats:number;amount:string;payment:string;status:string;created:string};
type Payment={ref:string;booking:string;amount:string;method:string;status:string;created:string};
type Activity={id:string;title:string;detail:string;time:string};

function variant(value:string){const v=value.toLowerCase();if(v.includes("active")||v.includes("paid")||v.includes("settled")||v.includes("confirmed")||v.includes("completed"))return "success" as const;if(v.includes("review")||v.includes("pending")||v.includes("awaiting"))return "warning" as const;if(v.includes("suspend")||v.includes("removed")||v.includes("cancel"))return "destructive" as const;return "secondary" as const;}

export function PassengerDetail({initialPassenger,bookings,payments,activity}:{initialPassenger:Passenger;bookings:Booking[];payments:Payment[];activity:Activity[]}) {
 const router=useRouter(); const [passenger,setPassenger]=useState(initialPassenger); const [editOpen,setEditOpen]=useState(false); const [removeOpen,setRemoveOpen]=useState(false); const [saving,setSaving]=useState(false); const [message,setMessage]=useState<string|null>(null);
 async function patch(update:Record<string,unknown>){setSaving(true);setMessage(null);try{const r=await fetch(`/api/admin/passengers/${passenger.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(update)});const p=await r.json().catch(()=>null);if(!r.ok){setMessage(p?.error??"Unable to update passenger");return false;}setPassenger(c=>({...c,...update,updatedAt:new Date().toISOString()} as Passenger));router.refresh();return true;}finally{setSaving(false);}}
 async function save(fd:FormData){const ok=await patch({name:String(fd.get("name")||"").trim(),email:String(fd.get("email")||"").trim(),phone:String(fd.get("phone")||"").trim(),city:String(fd.get("city")||"").trim()});if(ok){setEditOpen(false);setMessage("Passenger profile updated.");}}
 async function remove(){setSaving(true);try{const r=await fetch(`/api/admin/passengers/${passenger.id}`,{method:"DELETE"});if(r.ok){router.push("/admin");router.refresh();}else{const p=await r.json().catch(()=>null);setMessage(p?.error??"Unable to remove passenger");}}finally{setSaving(false);}}

 const initials = passenger.name.split(/\s+/).filter(Boolean).map(part=>part[0]).join("").slice(0,2).toUpperCase();

 return (
  <DetailShell section="Passengers" record={passenger.name}>
   {message ? <Notice className="mb-5">{message}</Notice> : null}

   <RecordHeader
    leading={
     passenger.profileImageUrl ? (
      <Image src={passenger.profileImageUrl} alt={`${passenger.name} profile photo`} width={72} height={72} unoptimized className="size-16 shrink-0 rounded-2xl object-cover ring-1 ring-line sm:size-[72px]"/>
     ) : (
      <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-lime-soft text-xl font-extrabold tracking-[-.03em] text-olive-dark sm:size-[72px] sm:text-2xl">{initials}</div>
     )
    }
    eyebrow="Passenger"
    title={passenger.name}
    badges={<Badge variant={variant(passenger.status)}>{passenger.status}</Badge>}
    meta={
     <>
      <MetaItem icon={Mail}>{passenger.email}</MetaItem>
      <MetaItem icon={MapPin}>{passenger.city}</MetaItem>
     </>
    }
    actions={
     <>
      <Button variant="outline" onClick={()=>setEditOpen(true)}><Pencil/>Edit</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Review"})}>Mark review</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Suspended"})}><Ban/>Suspend</Button>
      <Button onClick={()=>void patch({status:"Active"})}><UserCheck/>Activate</Button>
     </>
    }
   />

   <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,.65fr)]">
    <div className="min-w-0 space-y-6">
     <SectionCard title="Passenger profile" description="Contact and customer account information.">
      <DetailList
       items={[
        {label:"Email",value:passenger.email,icon:Mail},
        {label:"Phone",value:passenger.phone||"Not provided",icon:Phone},
        {label:"Home city",value:passenger.city,icon:MapPin},
        {label:"Trips",value:String(passenger.tripsCount),icon:Route},
       ]}
      />
     </SectionCard>

     <SectionCard title="Booking history" description={`${bookings.length} bookings linked to this passenger.`}>
      {bookings.length ? (
       <Table>
        <TableHeader>
         <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5 sm:pl-6">Booking</TableHead>
          <TableHead>Trip</TableHead>
          <TableHead>Seats</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead className="pr-5 sm:pr-6">Status</TableHead>
         </TableRow>
        </TableHeader>
        <TableBody>
         {bookings.map(b=>(
          <TableRow key={b.id}>
           <TableCell className="pl-5 sm:pl-6"><Link className={tableLink} href={`/admin/bookings/${b.id}`}>{b.id}</Link></TableCell>
           <TableCell><Link className="whitespace-nowrap font-semibold text-body underline-offset-4 transition-colors hover:text-olive hover:underline" href={`/admin/trips/${b.tripId}`}>{b.route}</Link></TableCell>
           <TableCell className="tabular">{b.seats}</TableCell>
           <TableCell className="tabular font-bold text-body">{b.amount}</TableCell>
           <TableCell className="pr-5 sm:pr-6"><Badge variant={variant(b.status)}>{b.status}</Badge></TableCell>
          </TableRow>
         ))}
        </TableBody>
       </Table>
      ) : <EmptyState>No related records.</EmptyState>}
     </SectionCard>

     <SectionCard title="Payments" description="Payments associated with this passenger.">
      {payments.length ? (
       <Table>
        <TableHeader>
         <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5 sm:pl-6">Reference</TableHead>
          <TableHead>Booking</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead>Method</TableHead>
          <TableHead className="pr-5 sm:pr-6">Status</TableHead>
         </TableRow>
        </TableHeader>
        <TableBody>
         {payments.map(p=>(
          <TableRow key={p.ref}>
           <TableCell className="pl-5 sm:pl-6"><Link className={tableLink} href={`/admin/payments/${p.ref}`}>{p.ref}</Link></TableCell>
           <TableCell className="whitespace-nowrap">{p.booking}</TableCell>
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
     <SectionCard title="Activity" description="Passenger-specific audit history.">
      <ActivityTimeline items={activity} empty="No activity yet." />
     </SectionCard>
     <SectionCard title="Administrative actions" titleClassName="text-danger" className="border-danger/25" description="Soft removal preserves booking and payment history.">
      <div className="px-5 py-5 sm:px-6">
       <Button variant="destructive" onClick={()=>setRemoveOpen(true)}><Trash2/>Remove passenger</Button>
      </div>
     </SectionCard>
    </div>
   </div>

   <Dialog open={editOpen} onOpenChange={setEditOpen}>
    <DialogContent>
     <DialogHeader>
      <DialogTitle>Edit passenger</DialogTitle>
      <DialogDescription>Update account and contact details.</DialogDescription>
     </DialogHeader>
     <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
      <div className="space-y-4 px-6 py-5">
       <Field label="Full name" id="p-name"><Input id="p-name" name="name" defaultValue={passenger.name} required/></Field>
       <Field label="Email" id="p-email"><Input id="p-email" name="email" type="email" defaultValue={passenger.email} required/></Field>
       <Field label="Phone" id="p-phone"><Input id="p-phone" name="phone" defaultValue={passenger.phone}/></Field>
       <Field label="Home city" id="p-city"><Input id="p-city" name="city" defaultValue={passenger.city} required/></Field>
      </div>
      <DialogFooter>
       <Button type="button" variant="outline" onClick={()=>setEditOpen(false)}>Cancel</Button>
       <Button type="submit" disabled={saving}>{saving?"Saving...":"Save changes"}</Button>
      </DialogFooter>
     </form>
    </DialogContent>
   </Dialog>

   <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
    <DialogContent>
     <DialogHeader>
      <DialogTitle>Remove {passenger.name}?</DialogTitle>
      <DialogDescription>Historical bookings and payments remain intact.</DialogDescription>
     </DialogHeader>
     <DialogFooter>
      <Button variant="outline" onClick={()=>setRemoveOpen(false)}>Cancel</Button>
      <Button variant="destructive" onClick={()=>void remove()} disabled={saving}><Trash2/>Remove passenger</Button>
     </DialogFooter>
    </DialogContent>
   </Dialog>
  </DetailShell>
 );
}
function Field({label,id,children}:{label:string;id:string;children:React.ReactNode}){return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>}
