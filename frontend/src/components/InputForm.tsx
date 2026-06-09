import { useState } from "react";

import { Button } from "@/components/ui/button";

import { SquarePen, Brain, Send, StopCircle, Zap, Cpu } from "lucide-react";

import { Textarea } from "@/components/ui/textarea";

import {

  Select,

  SelectContent,

  SelectItem,

  SelectTrigger,

  SelectValue,

} from "@/components/ui/select";



interface InputFormProps {

  onSubmit: (inputValue: string, effort: string, model: string) => void;

  onCancel: () => void;

  isLoading: boolean;

  hasHistory: boolean;

}



export const InputForm: React.FC<InputFormProps> = ({

  onSubmit,

  onCancel,

  isLoading,

  hasHistory,

}) => {

  const [internalInputValue, setInternalInputValue] = useState("");

  const [effort, setEffort] = useState("medium");

  const [model, setModel] = useState("qwen-plus");



  const handleInternalSubmit = (e?: React.FormEvent) => {

    if (e) e.preventDefault();

    if (!internalInputValue.trim()) return;

    onSubmit(internalInputValue, effort, model);

    setInternalInputValue("");

  };



  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {

    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {

      e.preventDefault();

      handleInternalSubmit();

    }

  };



  const isSubmitDisabled = !internalInputValue.trim() || isLoading;



  return (

    <form

      onSubmit={handleInternalSubmit}

      className="flex flex-col gap-3 p-3 pb-4"

    >

      <div className="input-card">

        <div className="flex flex-row items-end gap-2 px-3 py-3">

          <Textarea

            value={internalInputValue}

            onChange={(e) => setInternalInputValue(e.target.value)}

            onKeyDown={handleKeyDown}

            placeholder="输入你的研究问题，例如：人工智能在医疗领域有哪些最新应用？"

            className="w-full text-foreground placeholder:text-muted-foreground resize-none border-0 focus:outline-none focus:ring-0 outline-none focus-visible:ring-0 shadow-none bg-transparent md:text-base min-h-[48px] max-h-[200px]"

            rows={1}

          />

          {isLoading ? (

            <Button

              type="button"

              variant="ghost"

              size="icon"

              className="text-destructive hover:text-destructive/80 hover:bg-destructive/10 shrink-0 rounded-full"

              onClick={onCancel}

            >

              <StopCircle className="h-5 w-5" />

            </Button>

          ) : (

            <Button

              type="submit"

              className="shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 px-4 gap-1.5"

              disabled={isSubmitDisabled}

            >

              Search

              <Send className="h-4 w-4" />

            </Button>

          )}

        </div>

      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">

        <div className="flex flex-row gap-2 flex-wrap">

          <div className="flex flex-row items-center gap-2 bg-secondary border border-border text-secondary-foreground rounded-xl px-3 py-1.5 text-sm">

            <Brain className="h-4 w-4" />

            <span>Effort</span>

            <Select value={effort} onValueChange={setEffort}>

              <SelectTrigger className="w-[100px] h-7 bg-transparent border-none cursor-pointer p-0 font-medium text-foreground">

                <SelectValue placeholder="Effort" />

              </SelectTrigger>

              <SelectContent className="bg-popover border-border text-popover-foreground">

                <SelectItem value="low" className="cursor-pointer">

                  Low

                </SelectItem>

                <SelectItem value="medium" className="cursor-pointer">

                  Medium

                </SelectItem>

                <SelectItem value="high" className="cursor-pointer">

                  High

                </SelectItem>

              </SelectContent>

            </Select>

          </div>

          <div className="flex flex-row items-center gap-2 bg-secondary border border-border text-secondary-foreground rounded-xl px-3 py-1.5 text-sm">

            <Cpu className="h-4 w-4" />

            <span>Model</span>

            <Select value={model} onValueChange={setModel}>

              <SelectTrigger className="w-[130px] h-7 bg-transparent border-none cursor-pointer p-0 font-medium text-foreground">

                <SelectValue placeholder="Model" />

              </SelectTrigger>

              <SelectContent className="bg-popover border-border text-popover-foreground">

                <SelectItem value="qwen-turbo" className="cursor-pointer">

                  <div className="flex items-center">

                    <Zap className="h-4 w-4 mr-2 text-yellow-400" /> Qwen Turbo

                  </div>

                </SelectItem>

                <SelectItem value="qwen-plus" className="cursor-pointer">

                  <div className="flex items-center">

                    <Zap className="h-4 w-4 mr-2 text-orange-400" /> Qwen Plus

                  </div>

                </SelectItem>

                <SelectItem value="qwen-max" className="cursor-pointer">

                  <div className="flex items-center">

                    <Cpu className="h-4 w-4 mr-2 text-purple-400" /> Qwen Max

                  </div>

                </SelectItem>

              </SelectContent>

            </Select>

          </div>

        </div>

        {hasHistory && (

          <Button

            variant="outline"

            className="border-border text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer rounded-xl gap-1.5"

            onClick={() => window.location.reload()}

          >

            <SquarePen size={16} />

            New Search

          </Button>

        )}

      </div>

    </form>

  );

};

