"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Armchair,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Pencil,
  Route,
  UserRound,
  Users,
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
  SectionCard,
  tableLink,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Trip={id:string;publicId:string;fromCity:string;toCity:string;driverId:string;driverName:string;departureAt:string;seatCapacity:number;seatsBooked:number;fareCents:number;fare:string;status:string;createdAt:string;updatedAt:string};
type Booking={id:string;passengerId:string;passenger:string;seats:number;amount:string;payment:string;status:string};
type Safety={id:string;subject:string;priority:string;owner:string;status:string};
type Activity={id:string;title:string;detail:string;time:string};

function variant(value:string){const v=value.toLowerCase();if(v.includes("schedule"))return "default" as const;if(v.includes("completed")||v.includes("paid")||v.includes("confirmed"))return "success" as const;if(v.includes("boarding")||v.includes("full")||v.includes("review")||v.includes("waiting")||v.includes("investigat")||v.includes("awaiting"))return "warning" as const;if(v.includes("cancel")||v.includes("suspend")||v.includes("high"))return "destructive" as const;return "secondary" as const;}

export function TripDetail({initialTrip,bookings,safetyCases,activity}:{initialTrip:Trip;bookings:Booking[];safetyCases:Safety[];activity:Activity[]}) {
 const router=useRouter(); const [trip,setTrip]=useState(initialTrip); const [editOpen,setEditOpen]=useState(false); const [saving,setSaving]=useState(false); const [message,setMessage]=useState<string|null>(null);
 async function patch(update:Record<string,unknown>){setSaving(true);setMessage(null);try{const r=await fetch(`/api/admin/trips/${trip.publicId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(update)});const p=await r.json().catch(()=>null);if(!r.ok){setMessage(p?.error??"Unable to update trip");return false;}setTrip(c=>({...c,...update,status:String(update.status??c.status),updatedAt:new Date().toISOString()} as Trip));router.refresh();return true;}finally{setSaving(false);}}
 async function save(fd:FormData){const ok=await patch({fromCity:String(fd.get("fromCity")||"").trim(),toCity:String(fd.get("toCity")||"").trim(),driverName:String(fd.get("driverName")||"").trim(),departureAt:String(fd.get("departureAt")||""),seatCapacity:Number(fd.get("seatCapacity")),fare:Number(fd.get("fare"))});if(ok){setEditOpen(false);setMessage("Trip updated.");}}

 const departure = new Date(trip.departureAt).toLocaleString("en-ZA");
 const seatShare = trip.seatCapacity ? Math.min(100, (trip.seatsBooked / trip.seatCapacity) * 100) : 0;

 return (
  <DetailShell section="Trips" record={trip.publicId}>
   {message ? <Notice className="mb-5">{message}</Notice> : null}

   <RecordHeader
    eyebrowIcon={Route}
    eyebrow={`Trip · ${trip.publicId}`}
    title={<>{trip.fromCity} → {trip.toCity}</>}
    badges={<Badge variant={variant(trip.status)}>{trip.status}</Badge>}
    meta={
     <>
      <MetaItem icon={CalendarClock}>{departure}</MetaItem>
      <MetaItem icon={Users}>{trip.seatsBooked}/{trip.seatCapacity} seats</MetaItem>
     </>
    }
    actions={
     <>
      <Button variant="outline" onClick={()=>setEditOpen(true)}><Pencil/>Edit</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Boarding"})}>Boarding</Button>
      <Button onClick={()=>void patch({status:"Completed"})}><CheckCircle2/>Complete</Button>
      <Button variant="destructive" onClick={()=>void patch({status:"Cancelled"})}><XCircle/>Cancel</Button>
     </>
    }
   />

   <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,.6fr)]">
    <div className="min-w-0 space-y-6">
     <SectionCard title="Trip details" description="Operational route, driver and capacity information.">
      <div className="grid gap-5 border-b border-divider px-5 py-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_240px] md:items-center">
       <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0">
         <p className="text-xs font-semibold text-muted">From</p>
         <p className="mt-0.5 truncate text-lg font-extrabold tracking-[-.02em]">{trip.fromCity}</p>
        </div>
        <div aria-hidden="true" className="flex min-w-10 flex-1 items-center gap-1.5 px-1">
         <span className="size-2.5 shrink-0 rounded-full bg-lime ring-2 ring-mark/40" />
         <span className="h-0 flex-1 border-t-2 border-dashed border-mark/60" />
         <span className="size-2.5 shrink-0 rounded-full bg-ink" />
        </div>
        <div className="min-w-0 text-right">
         <p className="text-xs font-semibold text-muted">To</p>
         <p className="mt-0.5 truncate text-lg font-extrabold tracking-[-.02em]">{trip.toCity}</p>
        </div>
       </div>
       <div className="rounded-2xl bg-canvas px-4 py-3">
        <div className="flex items-baseline justify-between gap-3 text-xs font-semibold text-muted">
         <span>Booked seats</span>
         <span className="tabular text-sm font-extrabold text-body">{trip.seatsBooked}/{trip.seatCapacity}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-field">
         <div className="h-full rounded-full bg-lime shadow-[inset_0_0_0_1px_rgba(103,145,0,.35)]" style={{width:`${seatShare}%`}} />
        </div>
       </div>
      </div>
      <DetailList
       columns={3}
       items={[
        {label:"Driver",value:trip.driverName,icon:UserRound},
        {label:"Departure",value:departure,icon:CalendarClock},
        {label:"Fare",value:trip.fare,icon:Banknote},
        {label:"Seat capacity",value:String(trip.seatCapacity),icon:Armchair},
        {label:"Booked seats",value:String(trip.seatsBooked),icon:Users},
        {label:"Status",value:trip.status,icon:CircleDot},
       ]}
      />
     </SectionCard>

     <SectionCard title="Bookings" description={`${bookings.length} passenger bookings on this trip.`}>
      {bookings.length ? (
       <Table>
        <TableHeader>
         <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5 sm:pl-6">Booking</TableHead>
          <TableHead>Passenger</TableHead>
          <TableHead>Seats</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead className="pr-5 sm:pr-6">Status</TableHead>
         </TableRow>
        </TableHeader>
        <TableBody>
         {bookings.map(b=>(
          <TableRow key={b.id}>
           <TableCell className="pl-5 sm:pl-6"><Link className={tableLink} href={`/admin/bookings/${b.id}`}>{b.id}</Link></TableCell>
           <TableCell><Link className="whitespace-nowrap font-semibold text-body underline-offset-4 transition-colors hover:text-olive hover:underline" href={`/admin/passengers/${b.passengerId}`}>{b.passenger}</Link></TableCell>
           <TableCell className="tabular">{b.seats}</TableCell>
           <TableCell className="tabular font-bold text-body">{b.amount}</TableCell>
           <TableCell className="pr-5 sm:pr-6"><Badge variant={variant(b.status)}>{b.status}</Badge></TableCell>
          </TableRow>
         ))}
        </TableBody>
       </Table>
      ) : <EmptyState>No related records.</EmptyState>}
     </SectionCard>

     <SectionCard title="Safety cases" description="Issues linked to this journey.">
      {safetyCases.length ? (
       <Table>
        <TableHeader>
         <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5 sm:pl-6">Case</TableHead>
          <TableHead>Subject</TableHead>
          <TableHead>Priority</TableHead>
          <TableHead className="pr-5 sm:pr-6">Status</TableHead>
         </TableRow>
        </TableHeader>
        <TableBody>
         {safetyCases.map(s=>(
          <TableRow key={s.id}>
           <TableCell className="pl-5 sm:pl-6"><Link className={tableLink} href={`/admin/safety/${s.id}`}>{s.id}</Link></TableCell>
           <TableCell className="min-w-48 text-body">{s.subject}</TableCell>
           <TableCell><Badge variant={variant(s.priority)}>{s.priority}</Badge></TableCell>
           <TableCell className="pr-5 sm:pr-6"><Badge variant={variant(s.status)}>{s.status}</Badge></TableCell>
          </TableRow>
         ))}
        </TableBody>
       </Table>
      ) : <EmptyState>No related records.</EmptyState>}
     </SectionCard>
    </div>

    <div className="min-w-0 space-y-6">
     <SectionCard title="Activity" description="Trip lifecycle and changes.">
      <ActivityTimeline items={activity} empty="No activity yet." />
     </SectionCard>
     <SectionCard title="Quick status" description="Move the trip through its operational lifecycle.">
      <div className="grid gap-2 px-5 py-5 sm:px-6">
       <Button variant="outline" className="justify-start" onClick={()=>void patch({status:"On schedule"})}><CalendarClock/>On schedule</Button>
       <Button variant="outline" className="justify-start" onClick={()=>void patch({status:"Full"})}><Users/>Mark full</Button>
       <Button variant="outline" className="justify-start" onClick={()=>void patch({status:"Suspended"})}><XCircle/>Suspend</Button>
      </div>
     </SectionCard>
    </div>
   </div>

   <Dialog open={editOpen} onOpenChange={setEditOpen}>
    <DialogContent className="max-w-2xl">
     <DialogHeader>
      <DialogTitle>Edit trip</DialogTitle>
      <DialogDescription>Update route, driver, departure, capacity and fare.</DialogDescription>
     </DialogHeader>
     <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
      <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
       <Field label="From" id="t-from"><Input id="t-from" name="fromCity" defaultValue={trip.fromCity} required/></Field>
       <Field label="To" id="t-to"><Input id="t-to" name="toCity" defaultValue={trip.toCity} required/></Field>
       <Field label="Driver" id="t-driver"><Input id="t-driver" name="driverName" defaultValue={trip.driverName} required/></Field>
       <Field label="Departure" id="t-departure"><Input id="t-departure" name="departureAt" type="datetime-local" defaultValue={trip.departureAt.slice(0,16)} required/></Field>
       <Field label="Seat capacity" id="t-seats"><Input id="t-seats" name="seatCapacity" type="number" min="1" max="8" defaultValue={trip.seatCapacity} required/></Field>
       <Field label="Fare" id="t-fare"><Input id="t-fare" name="fare" type="number" min="1" step="1" defaultValue={trip.fareCents/100} required/></Field>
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
