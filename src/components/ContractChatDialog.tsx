import { useEffect, useRef, useState } from "react";
import { Loader2, Send, Star } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Msg = {
  id: string;
  contract_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contractId: string;
  counterpartyId: string;
  counterpartyLabel: string;
  assetTitle?: string;
}

export function ContractChatDialog({
  open, onOpenChange, contractId, counterpartyId, counterpartyLabel, assetTitle,
}: Props) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("contract_id", contractId)
        .order("created_at", { ascending: true });
      if (!cancelled) {
        setMsgs((data ?? []) as Msg[]);
        setLoading(false);
      }
    })();

    const channel = supabase
      .channel(`messages:${contractId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `contract_id=eq.${contractId}` },
        (payload) => {
          setMsgs((prev) => prev.some((m) => m.id === (payload.new as Msg).id) ? prev : [...prev, payload.new as Msg]);
        })
      .subscribe();

    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [open, contractId, user]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    if (trimmed.length > 4000) { toast.error("Message too long"); return; }
    setSending(true);
    const { error } = await supabase.from("messages").insert({
      contract_id: contractId,
      sender_id: user.id,
      content: trimmed,
    });
    setSending(false);
    if (error) { toast.error(error.message); return; }
    setText("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Conversation · {counterpartyLabel}</DialogTitle>
          {assetTitle && <DialogDescription>About: {assetTitle}</DialogDescription>}
        </DialogHeader>
        <Tabs defaultValue="chat">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="chat">Chat</TabsTrigger>
            <TabsTrigger value="rating">Rate</TabsTrigger>
          </TabsList>
          <TabsContent value="chat" className="mt-4">
            <div ref={scrollRef} className="h-80 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3">
              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : msgs.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  No messages yet. Say hello.
                </div>
              ) : (
                <div className="space-y-2">
                  {msgs.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div className={cn(
                          "max-w-[75%] rounded-lg px-3 py-2 text-sm",
                          mine ? "bg-primary text-primary-foreground" : "bg-card border border-border"
                        )}>
                          <div className="whitespace-pre-wrap break-words">{m.content}</div>
                          <div className={cn("mt-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                            {format(new Date(m.created_at), "MMM d, HH:mm")}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <form onSubmit={send} className="mt-3 flex gap-2">
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type a message…"
                maxLength={4000}
                disabled={sending}
              />
              <Button type="submit" disabled={sending || !text.trim()} className="bg-gradient-primary text-primary-foreground">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="rating" className="mt-4">
            <RatingPanel contractId={contractId} rateeId={counterpartyId} rateeLabel={counterpartyLabel} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function RatingPanel({ contractId, rateeId, rateeLabel }: { contractId: string; rateeId: string; rateeLabel: string }) {
  const { user } = useAuth();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [existing, setExisting] = useState<{ rating: number; comment: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("contract_ratings")
        .select("rating,comment")
        .eq("contract_id", contractId)
        .eq("rater_id", user.id)
        .maybeSingle();
      if (data) {
        setExisting(data);
        setRating(data.rating);
        setComment(data.comment ?? "");
      }
      setLoading(false);
    })();
  }, [user, contractId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (rating < 1 || rating > 5) { toast.error("Pick a star rating"); return; }
    if (comment.length > 2000) { toast.error("Comment too long"); return; }
    setBusy(true);
    const { error } = await supabase.from("contract_ratings").insert({
      contract_id: contractId,
      rater_id: user.id,
      ratee_id: rateeId,
      rating,
      comment: comment.trim() || null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Rating submitted");
    setExisting({ rating, comment: comment.trim() || null });
  };

  if (loading) {
    return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {existing ? "You've already rated this contract." : `How was your experience with ${rateeLabel}?`}
      </p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!!existing}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setRating(n)}
            className="p-1 disabled:cursor-not-allowed"
          >
            <Star
              className={cn(
                "h-7 w-7 transition",
                (hover || rating) >= n ? "fill-warning text-warning" : "text-muted-foreground"
              )}
            />
          </button>
        ))}
      </div>
      <Textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional feedback…"
        rows={3}
        maxLength={2000}
        disabled={!!existing}
      />
      {!existing && (
        <Button type="submit" disabled={busy || rating === 0} className="w-full bg-gradient-primary text-primary-foreground">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit rating"}
        </Button>
      )}
    </form>
  );
}
