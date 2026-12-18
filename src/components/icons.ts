/**
 * The icons the customer side draws, by the comps' Lucide names (Lucide 0.469
 * on the boards; the same names in `lucide-react`). One map, so a board's icon
 * name is the code's, and only these are bundled.
 */
import {
  ArrowLeft, Award, BadgeCheck, BookMarked, BookOpen, Bookmark, CalendarCheck, CalendarDays, Check, ChevronRight, CircleAlert,
  CircleCheck, CirclePause, CirclePlay, CircleX, Filter, Globe, Hourglass, House, Info, Languages, Layers, LayoutGrid, List,
  LoaderCircle, Lock, LockOpen, LogOut, Mail, MapPin, MessageCircle, MessageSquare, Mic, NotebookPen, Presentation, Receipt,
  RefreshCw, Repeat, School, Search, Send, Smartphone, ExternalLink, Star, Ticket, UserRound, UsersRound, Video, WifiOff, X,
  CalendarPlus, CalendarX, CircleDot, Clock, Copy, DoorOpen, FileText, Paperclip, Timer, TriangleAlert, Users,
  ArrowRight, Captions, Eye, EyeOff, Flag, Pencil, Play, Plus, Reply, Settings, Trash2, Link, Printer, QrCode, Share2, CreditCard, Download, Laptop, UserPlus, Shield, CircleHelp, Megaphone, type LucideIcon,
} from "lucide-react";

export const ICONS = {
  "arrow-left": ArrowLeft, award: Award, "book-marked": BookMarked, "book-open": BookOpen, "calendar-days": CalendarDays,
  check: Check, "chevron-right": ChevronRight, "circle-alert": CircleAlert, "circle-check": CircleCheck, "circle-pause": CirclePause,
  "circle-x": CircleX, globe: Globe, hourglass: Hourglass, house: House, info: Info, layers: Layers, "layout-grid": LayoutGrid,
  "loader-circle": LoaderCircle, lock: Lock, "log-out": LogOut, mail: Mail, "message-square": MessageSquare, "notebook-pen": NotebookPen,
  receipt: Receipt, "refresh-cw": RefreshCw, repeat: Repeat, search: Search, smartphone: Smartphone, "user-round": UserRound,
  "users-round": UsersRound, "wifi-off": WifiOff, x: X,
  // the catalogue (slice 1), and the icons a course may carry (`courses.icon`)
  "badge-check": BadgeCheck, bookmark: Bookmark, "calendar-check": CalendarCheck, "circle-play": CirclePlay, filter: Filter,
  languages: Languages, list: List, "lock-open": LockOpen, "map-pin": MapPin, "message-circle": MessageCircle, mic: Mic,
  presentation: Presentation, school: School, star: Star, ticket: Ticket, video: Video,
  // enrol (slice 2)
  "external-link": ExternalLink, send: Send,
  // today, schedule, live (slice 3)
  "calendar-plus": CalendarPlus, "calendar-x": CalendarX, "circle-dot": CircleDot, clock: Clock, copy: Copy, "door-open": DoorOpen,
  "file-text": FileText, paperclip: Paperclip, timer: Timer, "triangle-alert": TriangleAlert, users: Users,
  // lesson, discussion, rooms, messages (slice 4)
  "arrow-right": ArrowRight, captions: Captions, eye: Eye, "eye-off": EyeOff, flag: Flag, pencil: Pencil, play: Play, plus: Plus,
  reply: Reply, settings: Settings, "trash-2": Trash2,
  // grades, certificates, the check (slice 6)
  link: Link, printer: Printer, "qr-code": QrCode, "share-2": Share2,
  // account (slice 7)
  "credit-card": CreditCard, download: Download, laptop: Laptop, "user-plus": UserPlus,
  // shared pages and privacy lines (slice 9)
  shield: Shield, "circle-help": CircleHelp,
  // the looks (T17): the announcement bar
  megaphone: Megaphone,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Icons that point a way: mirrored right-to-left (the comps' `data-flip`). */
export const FLIPPED: ReadonlySet<IconName> = new Set(["arrow-left", "arrow-right", "chevron-right", "log-out", "reply"]);

/** A course's own icon (`courses.icon`, a Lucide name), or the open book when this build does not carry it. */
export const courseIcon = (name: string | null): IconName => (name !== null && name in ICONS ? (name as IconName) : "book-open");
