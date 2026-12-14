"use client";
import { useRef, useState } from "react";
import type { SupportOpenAction } from "@/components/messages/SupportStart";
import { SupportStart } from "@/components/messages/SupportStart";
import { SupportList } from "@/components/messages/SupportList";
import { SupportConversationView } from "@/components/messages/SupportConversation";
export const STATES = ["form", "retry-limit", "field-errors", "sending", "try-later", "error", "offline", "list", "list-replied", "list-empty", "loading", "list-error", "form-tradie"];
const id = "00000000-0000-4000-8000-000000000186";
export function SupportDemo({ state }: { state: string }) {
 const [sent, setSent] = useState<{ subject: string; text: string } | null>(null);
 const role = state === "form-tradie" ? "TRADIE" : "CUSTOMER";
 const limited = useRef(false);
 const open: SupportOpenAction = async input => {
   if (state === "retry-limit" && !limited.current) {
     limited.current = true;
     return { ok: false, error: "try-later", retryAfter: 121 };
   }
   setSent(input);
   return { ok: true, threadId: id };
 };
 if(sent) return <SupportConversationView viewerId={id} preview send={async()=>({ok:true,threadId:id})} thread={{id,subject:sent.subject,closed:false,latestMessageId:id,olderCursor:null,earlier:false,messages:[{id,author:"You",office:false,own:true,body:sent.text,at:"2026-11-12T00:00:00Z",when:"12 Nov, 1:00 pm",photos:[],seen:false}]}} />;
 if(state.startsWith("list")||state==="loading")return <SupportList role={role} preview loading={state==="loading"} data={state==="list-error"?null:{page:1,pages:1,threads:state==="list-empty"?[]:[{id,subject:"Account question",when:"12 Nov, 1:00 pm",unread:state==="list-replied"}]}} replied={{[id]:state==="list-replied"}} />;
 return <SupportStart role={role} preview={state} requestKey={id} initial={["sending","try-later","error"].includes(state)?{subject:"Account question",text:"Can you help me with my account?"}:undefined} action={open} onStarted={() => {}} />;
}
