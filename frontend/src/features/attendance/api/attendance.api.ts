import {
  attendanceDaySchema, attendanceMonthSchema, attendanceRecordSchema,
  type AttendanceDay, type AttendanceMonth, type AttendanceRecord, type AttendanceStatus, type CreateAttendanceInput,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiSend } from "../../../lib/axios";

export const fetchDay = (date: string): Promise<AttendanceDay> => apiGet("/attendance/daily-report", attendanceDaySchema, { params: { date } });
export const fetchMonth = (month: string): Promise<AttendanceMonth> => apiGet("/attendance/monthly-report", attendanceMonthSchema, { params: { month } });

export const markAttendance = (input: CreateAttendanceInput): Promise<AttendanceRecord> =>
  apiSend("post", "/attendance", input, attendanceRecordSchema);

export const markMany = (records: CreateAttendanceInput[]): Promise<AttendanceRecord[]> =>
  apiSend("post", "/attendance/bulk", { records }, z.array(attendanceRecordSchema));

export const changeAttendance = (id: number, status: AttendanceStatus): Promise<AttendanceRecord> =>
  apiSend("patch", `/attendance/${id}`, { status }, attendanceRecordSchema);

export const attendanceKeys = {
  all: ["attendance"] as const,
  day: (date: string) => ["attendance", "day", date] as const,
  month: (month: string) => ["attendance", "month", month] as const,
};

export const attendanceDayQuery = (date: string) => queryOptions({ queryKey: attendanceKeys.day(date), queryFn: () => fetchDay(date) });
export const attendanceMonthQuery = (month: string) => queryOptions({ queryKey: attendanceKeys.month(month), queryFn: () => fetchMonth(month) });
