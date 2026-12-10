"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Flag,
  NotebookPen,
  Pencil,
  Route,
  ShieldAlert,
  UserRound,
  UserRoundCog,
} from "lucide-react";

import {
  ActivityTimeline,
  DetailList,
  DetailShell,
  MetaItem,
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
import { Textarea } from "@/components/ui/textarea";

type SafetyCase={id:string;publicId:string;subject:string;tripLabel:string;priority:string;owner:string;note:string;status:string;createdAt:string;updatedAt:string};
type Trip={id:string;route:string;driver:string;status:string}|null;
type Activity={id:string;title:string;detail:string;time:string};

function variant(v:string){const s=v.toLowerCase();if(s.includes("resolved")||s.includes("closed"))return "success" as const;if(s.includes("investigat")||s.includes("waiting")||s.includes("medium"))return "warning" as const;if(s.includes("high")||s.includes("open"))return "destructive" as const;return "secondary" as const;}

export function SafetyCaseDetail({initialCase,trip,activity}:{initialCase:SafetyCase;trip:Trip;activity:Activity[]}) {
 const router=useRouter(); const [item,setItem]=useState(initialCase); const [editOpen,setEditOpen]=useState(false); const [saving,setSaving]=useState(false); const [message,setMessage]=useState<string|null>(null);
 async function patch(update:Record<string,unknown>){setSaving(true);setMessage(null);try{const r=await fetch(`/api/admin/safety-cases/${item.publicId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(update)});const p=await r.json().catch(()=>null);if(!r.ok){setMessage(p?.error??"Unable to update case");return false;}setItem(c=>({...c,...update,status:String(update.status??c.status),updatedAt:new Date().toISOString()} as SafetyCase));router.refresh();return true;}finally{setSaving(false);}}
 async function save(fd:FormData){const ok=await patch({subject:String(fd.get("subject")||"").trim(),priority:String(fd.get("priority")||""),owner:String(fd.get("owner")||"").trim(),note:String(fd.get("note")||"").trim(),status:String(fd.get("status")||"")});if(ok){setEditOpen(false);setMessage("Safety case updated.");}}
 return (
  <DetailShell section="Safety" record={item.publicId} width="narrow">
   {message ? <Notice className="mb-5">{message}</Notice> : null}

   <RecordHeader
    eyebrowIcon={ShieldAlert}
    eyebrow={`Safety case · ${item.publicId}`}
    title={item.subject}
    badges={
     <>
      <Badge variant={variant(item.priority)}>{item.priority}</Badge>
      <Badge variant={variant(item.status)}>{item.status}</Badge>
     </>
    }
    meta={<MetaItem icon={Route}>{item.tripLabel}</MetaItem>}
    actions={
     <>
      <Button variant="outline" onClick={()=>setEditOpen(true)}><Pencil/>Edit</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Investigating"})}><UserRoundCog/>Investigate</Button>
      <Button variant="outline" onClick={()=>void patch({status:"Resolved"})}><CheckCircle2/>Resolve</Button>
      <Button onClick={()=>void patch({status:"Closed"})}>Close case</Button>
     </>
    }
   />

   <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)]">
    <div className="min-w-0 space-y-6">
     <SectionCard title="Case details" description="Investigation ownership, priority and notes.">
      <DetailList
       items={[
        {label:"Priority",value:item.priority,icon:Flag},
        {label:"Owner",value:item.owner,icon:UserRound},
        {label:"Status",value:item.status,icon:CircleDot},
        {label:"Created",value:new Date(item.createdAt).toLocaleString("en-ZA"),icon:CalendarClock},
       ]}
      />
      <div className="px-5 py-5 sm:px-6">
       <div className="rounded-2xl bg-canvas p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-muted"><NotebookPen className="size-3.5 text-olive"/>Internal note</div>
        <div className="mt-2 whitespace-pre-line text-sm leading-6 text-body">{item.note||"No internal note."}</div>
       </div>
      </div>
     </SectionCard>

     {trip ? (
      <SectionCard title="Related trip" description="Journey connected to this case.">
       <div className="px-5 py-5 sm:px-6">
        <RelatedLink href={`/admin/trips/${trip.id}`} icon={Route} title={trip.route} detail={<>{trip.driver} · {trip.status}</>} />
       </div>
      </SectionCard>
     ) : null}
    </div>

    <SectionCard title="Investigation history" description="Audit trail for this case." className="self-start">
     <ActivityTimeline items={activity} empty="No case activity yet." />
    </SectionCard>
   </div>

   <Dialog open={editOpen} onOpenChange={setEditOpen}>
    <DialogContent className="max-w-2xl">
     <DialogHeader>
      <DialogTitle>Edit safety case</DialogTitle>
      <DialogDescription>Update the investigation record, priority, owner and status.</DialogDescription>
     </DialogHeader>
     <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
      <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
       <div className="sm:col-span-2"><Field label="Subject" id="s-subject"><Input id="s-subject" name="subject" defaultValue={item.subject} required/></Field></div>
       <Field label="Priority" id="s-priority">
        <select id="s-priority" name="priority" defaultValue={item.priority} className={selectClass}>
         <option>Low</option>
         <option>Medium</option>
         <option>High</option>
        </select>
       </Field>
       <Field label="Owner" id="s-owner"><Input id="s-owner" name="owner" defaultValue={item.owner}/></Field>
       <Field label="Status" id="s-status">
        <select id="s-status" name="status" defaultValue={item.status} className={selectClass}>
         <option>Open</option>
         <option>Investigating</option>
         <option>Waiting</option>
         <option>Resolved</option>
         <option>Closed</option>
        </select>
       </Field>
       <div className="sm:col-span-2"><Field label="Internal note" id="s-note"><Textarea id="s-note" name="note" defaultValue={item.note}/></Field></div>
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
