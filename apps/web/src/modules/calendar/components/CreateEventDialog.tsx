import { useState, useEffect } from "react";
import {
  CalendarEventFormModal,
  useToast,
  type CalendarEventMember,
} from "@boilerplate/ui-common";
import {
  createCalendarEvent,
  checkCalendarAvailability,
  type BusyBlock,
} from "../api";
import { apiFetch } from "../../../core/api-client";

export function CreateEventDialog({
  isOpen,
  onClose,
  onCreated,
  initialDate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  initialDate: Date;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("private");
  const [attendees, setAttendees] = useState<CalendarEventMember[]>([]);
  const [availableMembers, setAvailableMembers] = useState<
    CalendarEventMember[]
  >([]);
  const [busyBlocks, setBusyBlocks] = useState<BusyBlock[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadMembers = async () => {
    try {
      const res = await apiFetch<{
        rows: Array<{
          id: string;
          userId?: string;
          user?: { id: string; name: string; email: string };
          name?: string;
          email?: string;
        }>;
      }>("/tenants/members");
      setAvailableMembers(
        res.rows.map((row) => ({
          userId: row.userId || row.user?.id || row.id,
          name: row.user?.name || row.name || "Unknown",
          email: row.user?.email || row.email || "",
        })),
      );
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const start = new Date(initialDate);
      start.setHours(9, 0, 0, 0);
      const end = new Date(initialDate);
      end.setHours(10, 0, 0, 0);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStartAt(start.toISOString().slice(0, 16));
      setEndAt(end.toISOString().slice(0, 16));
      setTitle("");
      setDescription("");
      setAttendees([]);
      void loadMembers();
    }
  }, [isOpen, initialDate]);

  useEffect(() => {
    if (attendees.length > 0 && startAt) {
      const from = new Date(startAt);
      from.setHours(0, 0, 0, 0);
      const to = new Date(from);
      to.setDate(to.getDate() + 1);
      checkCalendarAvailability({
        userIds: attendees.map((a) => a.userId),
        from: from.toISOString(),
        to: to.toISOString(),
      })
        .then(setBusyBlocks)
        .catch(console.error);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBusyBlocks([]);
    }
  }, [attendees, startAt]);

  const handleCreate = async () => {
    if (!title || !startAt || !endAt) {
      showToast("Title, start, and end times are required", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await createCalendarEvent({
        title,
        description,
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        visibility,
        attendees,
      });
      showToast("Event created successfully", "success");
      onCreated();
      onClose();
    } catch (error: unknown) {
      showToast((error as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CalendarEventFormModal
      isOpen={isOpen}
      title={title}
      description={description}
      startAt={startAt}
      endAt={endAt}
      visibility={visibility}
      attendees={attendees}
      availableMembers={availableMembers}
      busyBlocks={busyBlocks}
      isSubmitting={isSubmitting}
      onTitleChange={setTitle}
      onDescriptionChange={setDescription}
      onStartAtChange={setStartAt}
      onEndAtChange={setEndAt}
      onVisibilityChange={setVisibility}
      onToggleAttendee={(member) =>
        setAttendees((prev) =>
          prev.some((a) => a.userId === member.userId)
            ? prev.filter((a) => a.userId !== member.userId)
            : [...prev, member],
        )
      }
      onClose={onClose}
      onSubmit={() => void handleCreate()}
    />
  );
}
