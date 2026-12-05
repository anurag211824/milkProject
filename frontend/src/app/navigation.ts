import type { Permission } from "@milk/shared";
import {
  Beef, CalendarCheck, ChartColumn, History, ClipboardList, Droplets, HandCoins, House, IndianRupee, KeyRound, MessageCircle, Receipt, ReceiptIndianRupee, Scale,
  Stethoscope, Truck, UserRound, Users, UsersRound, Wheat, type LucideIcon,
} from "lucide-react";

export const NAV_GROUPS = ["today", "money", "farm", "team", "reports"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const NAV_GROUP_LABELS: Readonly<Record<NavGroup, string>> = {
  today: "Today",
  money: "Customers & money",
  farm: "Farm",
  team: "Team",
  reports: "Reports",
};

export interface NavItem {
  to: string;
  label: string;
  /** One-word name for the phone tab bar, where the full label would wrap. Defaults to label. */
  tabLabel?: string;
  /** One plain sentence shown on the home screen tile. */
  description: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the item; "any" means every signed-in user. */
  access: readonly Permission[] | "any";
  /** Shown as a task tile on the home screen. */
  task: boolean;
  group: NavGroup;
}

/**
 * Every screen in the app, in menu order. The sidebar (grouped), the phone tab bar (first four)
 * and the home tiles are all built from this list and the user's permissions.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Home", description: "Today at a glance", icon: House, access: "any", task: false, group: "today" },
  { to: "/register", label: "Daily register", tabLabel: "Register", description: "Enter this morning's or evening's milk for every customer", icon: ClipboardList, access: ["daily-entries:read", "daily-entries:write"], task: true, group: "today" },
  { to: "/deliveries", label: "Deliveries", description: "Today's round: tap Delivered at each stop", icon: Truck, access: ["deliveries:read", "deliveries:write", "deliveries:own"], task: true, group: "today" },
  { to: "/milk", label: "Milking", description: "Record each cow's milk for the session", icon: Droplets, access: ["milk-records:read", "milk-records:write", "milk-records:own"], task: true, group: "today" },
  { to: "/stock", label: "Milk stock", tabLabel: "Stock", description: "Milked, given, wasted and left over, session by session", icon: Scale, access: ["daily-stock:read"], task: true, group: "today" },
  { to: "/customers", label: "Customers", description: "Profiles, milk plans, milk history and balances", icon: Users, access: ["customers:read"], task: true, group: "money" },
  { to: "/bills", label: "Bills", description: "Make bills, see who owes money, send bills on WhatsApp", icon: Receipt, access: ["bills:read"], task: true, group: "money" },
  { to: "/payments", label: "Payments", description: "Take a payment and see today's cash, UPI and bank", icon: IndianRupee, access: ["payments:read", "payments:own"], task: true, group: "money" },
  { to: "/expenses", label: "Expenses", description: "Feed, medicine, power and other farm costs", icon: ReceiptIndianRupee, access: ["expenses:read"], task: true, group: "money" },
  { to: "/messages", label: "WhatsApp", description: "Bills, reminders and receipts sent, and any that failed", icon: MessageCircle, access: ["messages:read"], task: false, group: "money" },
  { to: "/cows", label: "Cows", description: "Every cow with her year of milk and her health", icon: Beef, access: ["cows:read"], task: true, group: "farm" },
  { to: "/health", label: "Cow health", tabLabel: "Health", description: "Sick cows, checkups due, and vet visits", icon: Stethoscope, access: ["cow-health:read"], task: true, group: "farm" },
  { to: "/feed", label: "Feed", description: "Fodder and concentrate given, and what it cost", icon: Wheat, access: ["cow-feed:read"], task: true, group: "farm" },
  { to: "/staff", label: "Staff", description: "Everyone who works here, their attendance and pay", icon: UsersRound, access: ["employees:read", "employees:read-basic"], task: true, group: "team" },
  { to: "/attendance", label: "Attendance", description: "Mark who came today in one tap each", icon: CalendarCheck, access: ["attendance:read"], task: true, group: "team" },
  { to: "/payroll", label: "Payroll", description: "Salary due from attendance; pay salary, advances and bonuses", icon: HandCoins, access: ["employee-payments:read"], task: true, group: "team" },
  { to: "/activity", label: "Activity log", tabLabel: "Activity", description: "Every change and deletion: who, when and what it was before", icon: History, access: ["audit-logs:read"], task: false, group: "team" },
  { to: "/users", label: "Staff logins", tabLabel: "Logins", description: "Choose which staff can sign in, and set their passwords", icon: KeyRound, access: ["users:manage"], task: true, group: "team" },
  { to: "/reports", label: "Reports", description: "Sales, money, milk, cows and staff for any dates, as Excel or PDF", icon: ChartColumn, access: ["reports:financial", "reports:operational"], task: true, group: "reports" },
  { to: "/profile", label: "My account", tabLabel: "Account", description: "Your attendance, password and screen colours", icon: UserRound, access: "any", task: true, group: "team" },
];

export function navItemsFor(permissions: readonly Permission[]): NavItem[] {
  return NAV_ITEMS.filter((item) => item.access === "any" || item.access.some((p) => permissions.includes(p)));
}
