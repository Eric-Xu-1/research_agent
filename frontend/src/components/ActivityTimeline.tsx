import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Loader2,
  Activity,
  Info,
  Search,
  TextSearch,
  Brain,
  Pen,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useEffect, useState } from "react";

export interface ProcessedEvent {
  title: string;
  data: any;
}

interface ActivityTimelineProps {
  processedEvents: ProcessedEvent[];
  isLoading: boolean;
}

export function ActivityTimeline({
  processedEvents,
  isLoading,
}: ActivityTimelineProps) {
  const [isTimelineCollapsed, setIsTimelineCollapsed] =
    useState<boolean>(false);

  const getEventIcon = (title: string, index: number) => {
    if (index === 0 && isLoading && processedEvents.length === 0) {
      return <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />;
    }
    if (title.toLowerCase().includes("generating")) {
      return <TextSearch className="h-3.5 w-3.5 text-primary" />;
    } else if (title.toLowerCase().includes("thinking")) {
      return <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />;
    } else if (title.toLowerCase().includes("reflection")) {
      return <Brain className="h-3.5 w-3.5 text-primary" />;
    } else if (title.toLowerCase().includes("research")) {
      return <Search className="h-3.5 w-3.5 text-primary" />;
    } else if (title.toLowerCase().includes("finalizing")) {
      return <Pen className="h-3.5 w-3.5 text-primary" />;
    }
    return <Activity className="h-3.5 w-3.5 text-primary" />;
  };

  useEffect(() => {
    if (!isLoading && processedEvents.length !== 0) {
      setIsTimelineCollapsed(true);
    }
  }, [isLoading, processedEvents]);

  const isLastActive =
    isLoading &&
    processedEvents.length > 0;

  return (
    <Card className="border border-border rounded-xl bg-secondary max-h-96 shadow-none">
      <CardHeader className="py-3 px-4">
        <CardDescription className="flex items-center justify-between">
          <div
            className="flex items-center justify-start text-sm w-full cursor-pointer gap-2 text-foreground font-medium"
            onClick={() => setIsTimelineCollapsed(!isTimelineCollapsed)}
          >
            <Search className="h-4 w-4 text-accent-foreground" />
            <span className="text-accent-foreground">Research Activity</span>
            {isTimelineCollapsed ? (
              <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground" />
            ) : (
              <ChevronUp className="h-4 w-4 ml-auto text-muted-foreground" />
            )}
          </div>
        </CardDescription>
      </CardHeader>
      {!isTimelineCollapsed && (
        <ScrollArea className="max-h-96 overflow-y-auto">
          <CardContent className="pt-0 px-4 pb-4">
            {isLoading && processedEvents.length === 0 && (
              <div className="relative pl-8 pb-4">
                <div className="absolute left-3 top-3.5 h-full w-0.5 bg-border" />
                <div className="absolute left-0.5 top-2 h-5 w-5 rounded-full bg-card border-2 border-primary flex items-center justify-center timeline-dot-active">
                  <Loader2 className="h-3 w-3 text-primary animate-spin" />
                </div>
                <div>
                  <p className="text-sm text-foreground font-medium">
                    Searching...
                  </p>
                </div>
              </div>
            )}
            {processedEvents.length > 0 ? (
              <div className="space-y-0">
                {processedEvents.map((eventItem, index) => {
                  const isActiveDot =
                    isLastActive && index === processedEvents.length - 1;
                  return (
                    <div key={index} className="relative pl-8 pb-4">
                      {index < processedEvents.length - 1 ||
                      (isLoading && index === processedEvents.length - 1) ? (
                        <div className="absolute left-3 top-3.5 h-full w-0.5 bg-border" />
                      ) : null}
                      <div
                        className={`absolute left-0.5 top-2 h-5 w-5 rounded-full bg-card border-2 border-primary flex items-center justify-center ${
                          isActiveDot ? "timeline-dot-active" : "bg-accent"
                        }`}
                      >
                        {getEventIcon(eventItem.title, index)}
                      </div>
                      <div>
                        <p className="text-sm text-foreground font-medium mb-0.5">
                          {eventItem.title}
                        </p>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {typeof eventItem.data === "string"
                            ? eventItem.data
                            : Array.isArray(eventItem.data)
                            ? (eventItem.data as string[]).join(", ")
                            : JSON.stringify(eventItem.data)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {isLoading && processedEvents.length > 0 && (
                  <div className="relative pl-8 pb-4">
                    <div className="absolute left-0.5 top-2 h-5 w-5 rounded-full bg-card border-2 border-primary flex items-center justify-center timeline-dot-active">
                      <Loader2 className="h-3 w-3 text-primary animate-spin" />
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">
                        Searching...
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : !isLoading ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground pt-10">
                <Info className="h-6 w-6 mb-3" />
                <p className="text-sm">No activity to display.</p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  Timeline will update during processing.
                </p>
              </div>
            ) : null}
          </CardContent>
        </ScrollArea>
      )}
    </Card>
  );
}
