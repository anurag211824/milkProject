import { createBrowserRouter, type RouteObject } from "react-router";
import {
  forgotPasswordAction, loginAction, loginLoader, logoutAction, profileAction, profileLoader, resetPasswordAction,
} from "../features/auth/routes";
import { activityLoader } from "../features/activity/routes";
import { attendanceLoader } from "../features/attendance/routes";
import { billLoader, billsLoader, newBillAction, newBillLoader } from "../features/bills/routes";
import { feedLoader } from "../features/cow-feed/routes";
import { homeLoader } from "../features/home/routes";
import { healthLoader } from "../features/cow-health/routes";
import { cowLoader, cowsLoader } from "../features/cows/routes";
import { stockLoader } from "../features/daily-stock/routes";
import { milkAction, milkLoader } from "../features/milk/routes";
import { customerAction, customerLoader, customersLoader, newCustomerAction, newCustomerLoader } from "../features/customers/routes";
import { registerAction, registerLoader } from "../features/daily-entries/routes";
import { deliveriesLoader } from "../features/deliveries/routes";
import { expensesLoader } from "../features/expenses/routes";
import { messagesLoader } from "../features/messages/routes";
import { paymentsLoader } from "../features/payments/routes";
import { payrollLoader } from "../features/payroll/routes";
import { reportsLoader } from "../features/reports/routes";
import { staffLoader, staffProfileLoader } from "../features/staff/routes";
import { usersAction, usersLoader } from "../features/users/routes";
import { appLoader } from "./appLoader";
import { AppShell } from "./layouts/AppShell";
import { AuthLayout } from "./layouts/AuthLayout";
import { AppLoading } from "./pages/AppLoading";
import { ForbiddenPage } from "./pages/ForbiddenPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RouteErrorPage } from "./pages/RouteErrorPage";

// Loaders and actions load eagerly (they start fetching at once); page components are code-split.
const routes: RouteObject[] = [
  {
    Component: AuthLayout,
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: AppLoading,
    children: [
      {
        path: "/login",
        loader: loginLoader,
        action: loginAction,
        lazy: { Component: async () => (await import("../features/auth/pages/LoginPage")).LoginPage },
      },
      {
        path: "/forgot-password",
        action: forgotPasswordAction,
        lazy: { Component: async () => (await import("../features/auth/pages/ForgotPasswordPage")).ForgotPasswordPage },
      },
      {
        path: "/reset-password",
        action: resetPasswordAction,
        lazy: { Component: async () => (await import("../features/auth/pages/ResetPasswordPage")).ResetPasswordPage },
      },
    ],
  },
  { path: "/logout", action: logoutAction },
  {
    id: "app",
    path: "/",
    loader: appLoader,
    Component: AppShell,
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: AppLoading,
    children: [
      {
        index: true,
        loader: homeLoader,
        lazy: { Component: async () => (await import("../features/home/pages/HomePage")).HomePage },
      },
      {
        path: "profile",
        loader: profileLoader,
        action: profileAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/auth/pages/ProfilePage")).ProfilePage },
      },
      {
        path: "users",
        loader: usersLoader,
        action: usersAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/users/pages/UsersPage")).UsersPage },
      },
      {
        path: "register",
        loader: registerLoader,
        action: registerAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/daily-entries/pages/RegisterPage")).RegisterPage },
      },
      {
        path: "deliveries",
        loader: deliveriesLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/deliveries/pages/DeliveriesPage")).DeliveriesPage },
      },
      {
        path: "customers",
        loader: customersLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/customers/pages/CustomersPage")).CustomersPage },
      },
      {
        path: "customers/new",
        loader: newCustomerLoader,
        action: newCustomerAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/customers/pages/NewCustomerPage")).NewCustomerPage },
      },
      {
        path: "customers/:id",
        loader: customerLoader,
        action: customerAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/customers/pages/CustomerProfilePage")).CustomerProfilePage },
      },
      {
        path: "staff",
        loader: staffLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/staff/pages/StaffPage")).StaffPage },
      },
      {
        path: "attendance",
        loader: attendanceLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/attendance/pages/AttendancePage")).AttendancePage },
      },
      {
        path: "payroll",
        loader: payrollLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/payroll/pages/PayrollPage")).PayrollPage },
      },
      {
        path: "expenses",
        loader: expensesLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/expenses/pages/ExpensesPage")).ExpensesPage },
      },
      {
        path: "reports",
        loader: reportsLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/reports/pages/ReportsPage")).ReportsPage },
      },
      {
        path: "activity",
        loader: activityLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/activity/pages/ActivityPage")).ActivityPage },
      },
      {
        path: "staff/:id",
        loader: staffProfileLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/staff/pages/StaffProfilePage")).StaffProfilePage },
      },
      {
        path: "bills",
        loader: billsLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/bills/pages/BillsPage")).BillsPage },
      },
      {
        path: "bills/new",
        loader: newBillLoader,
        action: newBillAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/bills/pages/NewBillPage")).NewBillPage },
      },
      {
        path: "bills/:id",
        loader: billLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/bills/pages/BillPage")).BillPage },
      },
      {
        path: "payments",
        loader: paymentsLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/payments/pages/PaymentsPage")).PaymentsPage },
      },
      {
        path: "messages",
        loader: messagesLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/messages/pages/MessagesPage")).MessagesPage },
      },
      {
        path: "milk",
        loader: milkLoader,
        action: milkAction,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/milk/pages/MilkPage")).MilkPage },
      },
      {
        path: "cows",
        loader: cowsLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/cows/pages/CowsPage")).CowsPage },
      },
      {
        path: "cows/:id",
        loader: cowLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/cows/pages/CowProfilePage")).CowProfilePage },
      },
      {
        path: "health",
        loader: healthLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/cow-health/pages/HealthPage")).HealthPage },
      },
      {
        path: "feed",
        loader: feedLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/cow-feed/pages/FeedPage")).FeedPage },
      },
      {
        path: "stock",
        loader: stockLoader,
        ErrorBoundary: RouteErrorPage,
        lazy: { Component: async () => (await import("../features/daily-stock/pages/StockPage")).StockPage },
      },
      { path: "403", Component: ForbiddenPage },
      { path: "*", Component: NotFoundPage },
    ],
  },
];

export const router = createBrowserRouter(routes);
