import React from 'react';
import {
  Banknote,
  Bot,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  Folder,
  Handshake,
  Kanban,
  Landmark,
  LayoutDashboard,
  Library,
  LogOut,
  Package,
  Search,
  Shield,
  Store,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  security: Shield,
  members: Users,
  tenants: Building2,
  employees: Users,
  people: UserCheck,
  notes: FileText,
  tasks: Kanban,
  documents: Library,
  bpql: Database,
  'knowledge-bot': Bot,
  calendar: CalendarDays,
  crm: Handshake,
  accounting: Landmark,
  inventory: Package,
  retail: Store,
  assets: Briefcase,
  loans: Banknote,
  Landmark,
  Handshake,
  Package,
  Store,
  Briefcase,
  Banknote,
  UserCheck,
  Users,
  Bot,
  FileText,
  Kanban,
  Library,
  Database,
  Building2,
  Shield,
  LayoutDashboard,
  Folder,
  Search,
  LogOut,
  ChevronLeft,
  ChevronRight,
};

export interface AppIconProps {
  name?: string;
  className?: string;
  size?: number;
  icons?: Record<string, LucideIcon>;
}

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  className = '',
  size = 18,
  icons,
}) => {
  if (!name) return <Folder size={size} className={className} aria-hidden="true" />;
  const merged = icons ? { ...ICON_MAP, ...icons } : ICON_MAP;
  const IconComponent = merged[name] || merged[name.toLowerCase()] || Folder;
  return <IconComponent size={size} className={className} aria-hidden="true" />;
};
