import { Skeleton } from "@/components/feedback/Skeleton";
import styles from "./board-map.module.css";

export function BoardMapSkeleton() {
  return <div className={styles.skeleton} aria-hidden="true"><div>{[1, 2, 3, 4, 5].map(value => <Skeleton key={value} height={82} />)}</div><Skeleton height="100%" /></div>;
}
