import { appConfig } from "@/config/app.config";

// Temporary home page: proves the app runs and reads the central config.
export default function Home() {
  const { appointment, calendar, members } = appConfig;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-3xl font-semibold">Studental</h1>
      <p className="text-zinc-600 dark:text-zinc-400">Setup check: values read from the central config</p>
      <ul className="list-disc ps-5">
        <li>Default appointment: {appointment.defaultDurationMin} min</li>
        <li>Time grid: {appointment.gridMin} min</li>
        <li>Members: {members.min}–{members.max}</li>
        <li>Time zone: {calendar.timeZone}</li>
      </ul>
    </main>
  );
}
