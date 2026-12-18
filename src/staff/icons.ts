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
// T15a: the content screens' icons (E1–E5, E7).
import {
  ArrowDown, ArrowUp, CalendarClock, CalendarPlus, Captions, CircleHelp, CirclePlay, Copy, Ellipsis, Eye, GripVertical,
  History, Languages, Link, LockOpen, MapPin, MessageCircle, Presentation, NotebookPen, Paperclip, Pencil, Play, Timer, Users, Video,
} from "lucide-react";

export const STAFF_ICONS = {
  award: Award, "book-open": BookOpen, "building-2": Building2, "calendar-check": CalendarCheck, "calendar-days": CalendarDays,
  "chart-column": ChartColumn, check: Check, "chevron-down": ChevronDown, "circle-alert": CircleAlert, "circle-check": CircleCheck,
  "clipboard-check": ClipboardCheck, database: Database, "door-open": DoorOpen, download: Download, "file-text": FileText, fingerprint: Fingerprint,
  "hand-coins": HandCoins, house: House, "id-card": IdCard, info: Info, "key-round": KeyRound, layers: Layers, "layout-grid": LayoutGrid, "list-checks": ListChecks, "loader-circle": LoaderCircle,
  lock: Lock, mail: Mail, "mail-x": MailX, menu: Menu, "message-square": MessageSquare, "messages-square": MessagesSquare, mic: Mic,
  plus: Plus, printer: Printer, send: Send, receipt: Receipt, "refresh-cw": RefreshCw, repeat: Repeat, scale: Scale, school: School, settings: Settings, "table-2": Table2, "trash-2": Trash2, "undo-2": Undo2, upload: Upload,
  "user-plus": UserPlus, "user-round": UserRound, "users-round": UsersRound, x: X,
  "arrow-down": ArrowDown, "arrow-up": ArrowUp, "calendar-clock": CalendarClock, "calendar-plus": CalendarPlus, captions: Captions, "circle-dot": CircleDot,
  "circle-help": CircleHelp, "circle-play": CirclePlay, copy: Copy, ellipsis: Ellipsis, "external-link": ExternalLink, eye: Eye, flag: Flag,
  "grip-vertical": GripVertical, history: History, link: Link, "lock-open": LockOpen, "map-pin": MapPin, languages: Languages, "message-circle": MessageCircle, presentation: Presentation, "notebook-pen": NotebookPen, paperclip: Paperclip, pencil: Pencil,
  play: Play, timer: Timer, users: Users, video: Video,
  // T15b
  "arrow-right": ArrowRight, "chevron-left": ChevronLeft, "chevron-right": ChevronRight, reply: Reply, shield: Shield, "triangle-alert": TriangleAlert,
} satisfies Record<string, LucideIcon>;

export type StaffIconName = keyof typeof STAFF_ICONS;
