import React from 'react';
import { Clock, Users } from 'lucide-react';
import { Button } from '../Button';
import { Input, Select, Textarea } from '../FormControls';
import { Modal } from '../Modal';

export interface CalendarEventMember {
  userId: string;
  name: string;
  email: string;
}

export interface CalendarBusyBlock {
  userId: string;
  startAt: string;
  endAt: string;
  status?: string;
}

export interface CalendarEventFormModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  visibility: 'public' | 'private';
  attendees: CalendarEventMember[];
  availableMembers: CalendarEventMember[];
  busyBlocks: CalendarBusyBlock[];
  isSubmitting: boolean;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onStartAtChange: (value: string) => void;
  onEndAtChange: (value: string) => void;
  onVisibilityChange: (value: 'public' | 'private') => void;
  onToggleAttendee: (member: CalendarEventMember) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export const CalendarEventFormModal: React.FC<CalendarEventFormModalProps> = ({
  isOpen,
  title,
  description,
  startAt,
  endAt,
  visibility,
  attendees,
  availableMembers,
  busyBlocks,
  isSubmitting,
  onTitleChange,
  onDescriptionChange,
  onStartAtChange,
  onEndAtChange,
  onVisibilityChange,
  onToggleAttendee,
  onClose,
  onSubmit,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="Create Event"
    maxWidth="720px"
    footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={onSubmit} disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create Event'}
        </Button>
      </>
    }
  >
    <div className="flex flex-col gap-4">
      <Input label="Title" value={title} onChange={(e) => onTitleChange(e.target.value)} placeholder="Event Title" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input label="Start Time" type="datetime-local" value={startAt} onChange={(e) => onStartAtChange(e.target.value)} />
        <Input label="End Time" type="datetime-local" value={endAt} onChange={(e) => onEndAtChange(e.target.value)} />
      </div>
      <Select
        label="Visibility"
        value={visibility}
        options={[{ value: 'private', label: 'Private' }, { value: 'public', label: 'Public' }]}
        onChange={(e) => onVisibilityChange(e.target.value as 'public' | 'private')}
      />
      <Textarea label="Description" rows={3} value={description} onChange={(e) => onDescriptionChange(e.target.value)} />

      <div className="border-t border-[var(--border)] pt-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2 m-0">
          <Users size={16} aria-hidden="true" /> Attendees & Availability
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-[var(--border)] rounded-md p-2 max-h-48 overflow-y-auto">
            <p className="text-xs font-semibold mb-2 text-[var(--text-muted)] uppercase">Select Members</p>
            {availableMembers.map((member) => {
              const isSelected = attendees.some((a) => a.userId === member.userId);
              return (
                <button
                  key={member.userId}
                  type="button"
                  className={`w-full text-start p-2 text-xs rounded-md mb-1 transition-colors ${
                    isSelected ? 'bg-[var(--accent-bg)] text-[var(--accent)] font-medium' : 'hover:bg-[var(--surface-hover)]'
                  }`}
                  onClick={() => onToggleAttendee(member)}
                >
                  {member.name} ({member.email})
                </button>
              );
            })}
          </div>
          <div className="flex flex-col border border-[var(--border)] rounded-md p-3 bg-[var(--surface-soft)]">
            <p className="text-xs font-semibold mb-3 text-[var(--text-muted)] uppercase flex justify-between items-center">
              <span>Timeline (9 AM - 6 PM)</span>
              <Clock size={14} aria-hidden="true" />
            </p>
            {attendees.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] italic flex-1 flex items-center justify-center text-center">
                Select attendees to view their availability.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {attendees.map((attendee) => {
                  const userBlocks = busyBlocks.filter((b) => b.userId === attendee.userId);
                  const dayStart = new Date(startAt);
                  dayStart.setHours(9, 0, 0, 0);
                  const dayEnd = new Date(startAt);
                  dayEnd.setHours(18, 0, 0, 0);
                  const totalMs = dayEnd.getTime() - dayStart.getTime();
                  return (
                    <div key={attendee.userId} className="flex items-center gap-2">
                      <span className="text-xs font-medium w-24 truncate" title={attendee.name}>{attendee.name}</span>
                      <div className="flex-1 h-5 bg-emerald-500/15 rounded relative overflow-hidden border border-[var(--border)]">
                        {userBlocks.map((block, i) => {
                          const blockStart = new Date(block.startAt).getTime();
                          const blockEnd = new Date(block.endAt).getTime();
                          let leftPct = ((blockStart - dayStart.getTime()) / totalMs) * 100;
                          let widthPct = ((blockEnd - blockStart) / totalMs) * 100;
                          if (leftPct < 0) { widthPct += leftPct; leftPct = 0; }
                          if (leftPct + widthPct > 100) widthPct = 100 - leftPct;
                          if (leftPct > 100 || widthPct <= 0) return null;
                          const isTentative = block.status === 'tentative';
                          return (
                            <div
                              key={i}
                              className={`absolute top-0 bottom-0 ${isTentative ? 'bg-amber-500/70' : 'bg-rose-500/70'}`}
                              style={{ insetInlineStart: `${leftPct}%`, width: `${widthPct}%` }}
                              title={isTentative ? 'Tentative' : 'Busy'}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  </Modal>
);
