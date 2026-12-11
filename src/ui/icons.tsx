import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Baby, Banknote, BedDouble, Bell, Bike, BookOpen, Briefcase, Bus,
  Calendar, CalendarCheck, Camera, Car, ChartNoAxesColumn, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert,
  CircleCheck, CircleEllipsis, Clock, Coffee, Coins, CreditCard, Dog, Download, Droplet, Dumbbell, Eye, EyeOff,
  FileText, Film, Flag, Fuel, Gamepad2, Gauge, Gift, Globe, GraduationCap, Heart, House, Info, Landmark, Laptop,
  ListChecks, ListTodo, Lock, MapPin, Moon, Music, NotebookPen, Palette, Pencil, PiggyBank, Pin, Plane, Plus,
  Receipt, Repeat, Search, Settings, Share, Shield, Shirt, ShoppingBag, ShoppingBasket, Smartphone, Sparkles, Star,
  Sun, Tag, Target, Ticket, Trash2, TrendingUp, Upload, Utensils, Wallet, Wrench, X, Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * Every icon the app uses, by short name. Data (categories, goals) stores
 * these names, so do not rename them; add new ones instead.
 */
export const ICONS: Record<string, LucideIcon> = {
  // categories and goals
  basket: ShoppingBasket, utensils: Utensils, bus: Bus, car: Car, home: House, zap: Zap, heart: Heart,
  bag: ShoppingBag, film: Film, repeat: Repeat, plane: Plane, book: BookOpen, gift: Gift, sparkles: Sparkles,
  dots: CircleEllipsis, briefcase: Briefcase, laptop: Laptop, target: Target, piggy: PiggyBank, coffee: Coffee,
  phone: Smartphone, shirt: Shirt, dog: Dog, baby: Baby, bike: Bike, dumbbell: Dumbbell, game: Gamepad2,
  music: Music, camera: Camera, grad: GraduationCap, fuel: Fuel, wrench: Wrench, bed: BedDouble, ticket: Ticket,
  star: Star, globe: Globe, landmark: Landmark, droplet: Droplet, tag: Tag, flag: Flag, pin: MapPin,
  // money
  wallet: Wallet, card: CreditCard, cash: Banknote, coins: Coins, receipt: Receipt, in: ArrowDownLeft,
  out: ArrowUpRight, transfer: ArrowLeftRight, chart: ChartNoAxesColumn, trend: TrendingUp, gauge: Gauge,
  // interface
  plus: Plus, check: Check, x: X, left: ChevronLeft, right: ChevronRight, down: ChevronDown, search: Search,
  settings: Settings, bell: Bell, calendar: Calendar, calcheck: CalendarCheck, clock: Clock, note: NotebookPen,
  file: FileText, list: ListChecks, todo: ListTodo, pencil: Pencil, trash: Trash2, eye: Eye, eyeoff: EyeOff,
  lock: Lock, shield: Shield, info: Info, alert: CircleAlert, ok: CircleCheck, sun: Sun, moon: Moon,
  palette: Palette, share: Share, download: Download, upload: Upload, pinned: Pin,
}

/** Icons offered when the user picks one for a category or a goal. */
export const PICKABLE_ICONS = [
  'basket', 'utensils', 'coffee', 'bus', 'car', 'fuel', 'bike', 'home', 'zap', 'droplet', 'phone', 'heart',
  'dumbbell', 'bag', 'shirt', 'film', 'game', 'music', 'ticket', 'repeat', 'plane', 'bed', 'globe', 'book', 'grad',
  'gift', 'sparkles', 'dog', 'baby', 'camera', 'laptop', 'briefcase', 'wrench', 'landmark', 'piggy', 'target',
  'star', 'flag', 'tag', 'coins', 'dots',
]

export interface IconProps {
  name: string
  size?: number
  className?: string
  strokeWidth?: number
  /** Accessible name. Leave out for decorative icons (hidden from screen readers). */
  label?: string
}

export function Icon({ name, size = 20, className, strokeWidth = 1.9, label }: IconProps) {
  const Cmp = ICONS[name] ?? CircleEllipsis
  return (
    <Cmp
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  )
}
