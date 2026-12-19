import {
  BarChart3, Bell, BookOpen, Briefcase, CalendarDays, CalendarHeart, CheckSquare, ClipboardCheck, Dumbbell, FlaskConical,
  GraduationCap, Grid3x3, Home, LayoutDashboard, ListTodo, NotebookPen, Plane, RefreshCw, Search, Settings, Shield, Target,
  Timer, Users, Wallet, Warehouse, type LucideIcon,
} from 'lucide-react';

export interface NavItem { href: string; label: string; icon: LucideIcon; requiresOrg?: boolean; adminOnly?: boolean }
export interface NavSection { title: string; items: NavItem[] }

export const NAV: NavSection[] = [
  { title: 'Overview', items: [
    { href: '/', label: 'Dashboard', icon: Home },
    { href: '/search', label: 'Search', icon: Search },
    { href: '/notifications', label: 'Notifications', icon: Bell },
  ] },
  { title: 'Tasks', items: [
    { href: '/tasks', label: 'My Tasks', icon: CheckSquare },
    { href: '/planner', label: 'Daily Planner', icon: Timer },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  ] },
  { title: 'Work', items: [
    { href: '/projects', label: 'Projects', icon: Briefcase },
    { href: '/meetings', label: 'Meetings', icon: Users },
    { href: '/work', label: 'Executive View', icon: LayoutDashboard, requiresOrg: true },
  ] },
  { title: 'NPD', items: [
    { href: '/npd', label: 'NPD Pipeline', icon: FlaskConical, requiresOrg: true },
    { href: '/npd/approvals', label: 'Approvals', icon: ClipboardCheck, requiresOrg: true },
    { href: '/npd/planning', label: 'Supply Planning', icon: Warehouse, requiresOrg: true },
  ] },
  { title: 'Life', items: [
    { href: '/goals', label: 'Goals', icon: Target },
    { href: '/habits', label: 'Habits', icon: ListTodo },
    { href: '/finance', label: 'Finance', icon: Wallet },
    { href: '/fitness', label: 'Fitness', icon: Dumbbell },
    { href: '/travel', label: 'Travel', icon: Plane },
    { href: '/occasions', label: 'Important Dates', icon: CalendarHeart },
    { href: '/reading', label: 'Reading', icon: BookOpen },
    { href: '/journal', label: 'Journal', icon: NotebookPen },
    { href: '/pixels', label: 'Year in Pixels', icon: Grid3x3 },
    { href: '/learning', label: 'Learning', icon: GraduationCap },
  ] },
  { title: 'Insights & Settings', items: [
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    { href: '/settings', label: 'Settings', icon: Settings },
    { href: '/admin', label: 'Organization', icon: Shield, requiresOrg: true },
    { href: '/sync', label: 'Sync Center', icon: RefreshCw },
  ] },
];

/** All app routes (precached for offline use). */
export const APP_ROUTES = [...NAV.flatMap((s) => s.items.map((i) => i.href)), '/npd/idea', '/npd/project', '/projects/view', '/travel/view'];
export const MOBILE_TABS = ['/', '/tasks', '/calendar', '/npd', '/search'];
