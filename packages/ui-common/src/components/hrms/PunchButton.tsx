import React from 'react';
import { MapPin, Clock } from 'lucide-react';
import { Button } from "../Button";
import { StatusPill } from "../StatusIndicators";

export interface PunchButtonProps {
  punchedIn: boolean;
  insideGeofence: boolean;
  distanceMeters?: number;
  lastPunchTime?: string;
  isSubmitting?: boolean;
  onPunch: () => void;
}

export const PunchButton: React.FC<PunchButtonProps> = ({
  punchedIn,
  insideGeofence,
  distanceMeters,
  lastPunchTime,
  isSubmitting = false,
  onPunch,
}) => {

  return (
    <div className="p-4 rounded-lg border border-[var(--border)] flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <MapPin className="w-4 h-4" />
          <span>
            {insideGeofence
              ? 'Inside geofence'
              : 'Outside geofence'}
            {distanceMeters !== undefined ? ` (${distanceMeters}m)` : ''}
          </span>
        </div>
        <StatusPill
          label={
            punchedIn
              ? 'Clocked in'
              : 'Clocked out'
          }
          tone={punchedIn ? 'success' : 'neutral'}
        />
      </div>
      {lastPunchTime && (
        <div className="flex items-center gap-1.5 text-xs opacity-65">
          <Clock className="w-3.5 h-3.5" />
          <span>{lastPunchTime}</span>
        </div>
      )}
      <Button
        variant={punchedIn ? 'danger' : 'primary'}
        disabled={!insideGeofence}
        isLoading={isSubmitting}
        onClick={onPunch}
      >
        {punchedIn
          ? 'Punch out'
          : 'Punch in'}
      </Button>
    </div>
  );
};
