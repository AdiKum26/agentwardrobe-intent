import { Star } from "lucide-react";
export function Stars({ rating, reviews }: { rating: number; reviews?: number }) {
  return (
    <div className="flex items-center gap-1 text-xs" aria-label={`Rated ${rating} out of 5`}>
      <div className="flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(rating) ? "fill-rating text-rating" : "text-border"}`} />
        ))}
      </div>
      <span className="text-muted-foreground">{rating}{reviews != null && ` (${reviews.toLocaleString()})`}</span>
    </div>
  );
}
