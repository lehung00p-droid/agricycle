import { Skeleton } from "@/components/ui/form";
export default function QueueSkeleton(){
 return <div className="space-y-6" aria-busy="true">
 <Skeleton className="h-10 w-2/3"/><div className="queue-metrics">{[1,2,3].map(i=><Skeleton key={i} className="h-32"/>)}</div>
 {[1,2,3,4].map(i=><Skeleton key={i} className="h-16"/>)}</div>
}
