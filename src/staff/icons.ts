/**
 * The icons the staff side draws, by the comps' Lucide names (pinned 0.469 on the boards; the same names in
 * `lucide-react`). Apart from the customer side's map (`components/icons.ts`) so neither bundle carries the other's.
 */
import {
  // T15b: ArrowRight, ChevronLeft, ChevronRight, CircleDot, ExternalLink, Flag, Reply, Shield, TriangleAlert.
  ArrowRight, ChevronLeft, ChevronRight, CircleDot, ExternalLink, Flag, Reply, Shield, TriangleAlert,
  Award, BookOpen, Building2, CalendarCheck, CalendarDays, ChartColumn, Check, ChevronDown, CircleAlert, CircleCheck, ClipboardCheck,
  Database, DoorOpen, Download, FileText, Fingerprint, HandCoins, House, IdCard, Info, KeyRound, Layers, LayoutGrid, ListChecks, LoaderCircle, Lock, Mail, MailX, Menu,
  MessageSquare, MessagesSquare, Mic, Plus, Printer, Send, Receipt, RefreshCw, Repeat, Scale, School, Settings, Table2, Trash2, Undo2, Upload, UserPlus, UserRound, UsersRound, X,
  type LucideIcon,
} from "lucide-react";

export const STAFF_ICONS = {
  award: Award, "book-open": BookOpen, "building-2": Building2, "calendar-check": CalendarCheck, "calendar-days": CalendarDays,
  "chart-column": ChartColumn, check: Check, "chevron-down": ChevronDown, "circle-alert": CircleAlert, "circle-check": CircleCheck,
  "clipboard-check": ClipboardCheck, database: Database, "door-open": DoorOpen, download: Download, "file-text": FileText, fingerprint: Fingerprint,
  "hand-coins": HandCoins, house: House, "id-card": IdCard, info: Info, "key-round": KeyRound, layers: Layers, "layout-grid": LayoutGrid, "list-checks": ListChecks, "loader-circle": LoaderCircle,
  lock: Lock, mail: Mail, "mail-x": MailX, menu: Menu, "message-square": MessageSquare, "messages-square": MessagesSquare, mic: Mic,
  plus: Plus, printer: Printer, send: Send, receipt: Receipt, "refresh-cw": RefreshCw, repeat: Repeat, scale: Scale, school: School, settings: Settings, "table-2": Table2, "trash-2": Trash2, "undo-2": Undo2, upload: Upload,
  "user-plus": UserPlus, "user-round": UserRound, "users-round": UsersRound, x: X,
  // T15b
  "arrow-right": ArrowRight, "chevron-left": ChevronLeft, "chevron-right": ChevronRight, "circle-dot": CircleDot, "external-link": ExternalLink, flag: Flag, reply: Reply, shield: Shield, "triangle-alert": TriangleAlert,
} satisfies Record<string, LucideIcon>;

export type StaffIconName = keyof typeof STAFF_ICONS;
