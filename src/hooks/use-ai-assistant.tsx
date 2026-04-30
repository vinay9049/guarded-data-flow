import { createContext, useContext, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";

type Ctx = {
  pendingQuestion: string | null;
  consume: () => string | null;
  askAI: (question: string) => void;
};

const AIAssistantContext = createContext<Ctx | undefined>(undefined);

export function AIAssistantProvider({ children }: { children: ReactNode }) {
  const [pendingQuestion, setPending] = useState<string | null>(null);
  const navigate = useNavigate();

  const askAI = (question: string) => {
    setPending(question);
    navigate({ to: "/dashboard/assistant" });
  };

  const consume = () => {
    const q = pendingQuestion;
    setPending(null);
    return q;
  };

  return (
    <AIAssistantContext.Provider value={{ pendingQuestion, consume, askAI }}>
      {children}
    </AIAssistantContext.Provider>
  );
}

export function useAIAssistant() {
  const ctx = useContext(AIAssistantContext);
  if (!ctx) throw new Error("useAIAssistant must be inside AIAssistantProvider");
  return ctx;
}
