import {
  BarChart3, Bell, Boxes, Building2, ClipboardList, FileText, Factory, Folder, FormInput,
  History, Layers, LayoutDashboard, Package, Receipt, Ruler, ScanBarcode, ScrollText, Send,
  Settings, ShieldCheck, ShoppingCart, SlidersHorizontal, Tag, ToggleRight, Truck, Undo2,
  Upload, Users, Wallet, type LucideIcon,
} from "lucide-react";
import type { NavIcon } from "./nav-config";

export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard, package: Package, folder: Folder, tag: Tag, ruler: Ruler,
  layers: Layers, boxes: Boxes, history: History, truck: Truck, clipboard: ClipboardList,
  sliders: SlidersHorizontal, bell: Bell, barcode: ScanBarcode, factory: Factory,
  receipt: Receipt, users: Users, shopping: ShoppingCart, send: Send, undo: Undo2,
  file: FileText, wallet: Wallet, chart: BarChart3, settings: Settings, building: Building2,
  shield: ShieldCheck, toggle: ToggleRight, form: FormInput, upload: Upload, scroll: ScrollText,
};
