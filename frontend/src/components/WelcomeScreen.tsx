import { InputForm } from "./InputForm";
import { Sparkles } from "lucide-react";

interface WelcomeScreenProps {
  handleSubmit: (
    submittedInputValue: string,
    effort: string,
    model: string
  ) => void;
  onCancel: () => void;
  isLoading: boolean;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  handleSubmit,
  onCancel,
  isLoading,
}) => (
  <div className="h-full flex flex-col items-center justify-center text-center px-4 flex-1 w-full max-w-3xl mx-auto gap-8">
    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-accent border border-primary/30 text-accent-foreground text-xs font-medium">
      <Sparkles className="h-3.5 w-3.5" />
      AI Research Agent
    </div>
    <div>
      <h1 className="text-5xl md:text-6xl font-bold title-gradient mb-3 tracking-tight">
        Deep Research
      </h1>
      <p className="text-lg md:text-xl text-secondary-foreground max-w-md mx-auto">
        Ask a question and I&apos;ll search the web, analyze findings, and deliver a cited answer.
      </p>
    </div>
    <div className="w-full max-w-xl">
      <InputForm
        onSubmit={handleSubmit}
        isLoading={isLoading}
        onCancel={onCancel}
        hasHistory={false}
      />
    </div>
    <p className="text-xs text-muted-foreground">
      Powered by Qwen · Tavily · LangGraph
    </p>
  </div>
);
