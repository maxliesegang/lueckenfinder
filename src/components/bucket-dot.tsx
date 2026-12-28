import type { ResultBucketId } from "../result-buckets";

export function BucketDot({ bucket }: { bucket: ResultBucketId }) {
  return <span className="bucket-dot" data-bucket={bucket} aria-hidden="true" />;
}
