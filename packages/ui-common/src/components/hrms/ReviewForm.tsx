import React from 'react';
import { Star } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Textarea } from "../FormControls";

export interface ReviewFormProps {
  employeeName: string;
  cycleLabel: string;
  isSubmitting?: boolean;
  onSubmit: (payload: { rating: number; comments: string }) => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  employeeName,
  cycleLabel,
  isSubmitting = false,
  onSubmit,
}) => {
  const [rating, setRating] = React.useState(4);
  const [comments, setComments] = React.useState('');

  return (
    <Card
      title={`Performance review: ${employeeName}`}
      subtitle={cycleLabel}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({ rating, comments });
        }}
      >
        <div role="radiogroup" aria-label="Rating" className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === rating}
              onClick={() => setRating(value)}
              aria-label={`Rate ${value}`}
              className="p-1"
            >
              <Star
                className={`w-5 h-5 ${value <= rating ? 'text-amber-400 fill-amber-400' : 'opacity-30'}`}
              />
            </button>
          ))}
        </div>
        <Textarea
          label={'Feedback'}
          value={comments}
          onChange={(e) => setComments(e.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            {'Submit review'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
