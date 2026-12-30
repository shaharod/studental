"use client";
/** The building blocks of the design pass, shown together (see page.tsx). Sample names are fictional. */
import { useState } from "react";
import { Redesign } from "./redesign";
import { Badge, Pill } from "@/components/ui/badge";
import { BackButton, Button, IconButton } from "@/components/ui/button";
import { Card, CardRow, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField, TextField } from "@/components/ui/field";
import { TabCalendarIcon, TabCoursesIcon, TabHomeIcon, TabPatientsIcon, BookIcon, CalendarIcon, ClockIcon, InboxIcon, PencilIcon, TrashIcon, TwinsIcon } from "@/components/ui/icons";
import { PageTitle } from "@/components/ui/page-title";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Segmented } from "@/components/ui/segmented";

const COLORS = [
  ["page", "bg-page"],
  ["surface", "bg-surface"],
  ["surface-2", "bg-surface-2"],
  ["fill", "bg-fill"],
  ["ink", "bg-ink"],
  ["ink-2", "bg-ink-2"],
  ["ink-3", "bg-ink-3"],
  ["separator", "bg-separator"],
  ["accent", "bg-accent"],
  ["accent-tint", "bg-accent-tint"],
  ["danger", "bg-danger"],
  ["badge", "bg-badge"],
] as const;

export function Preview() {
  const [view, setView] = useState<"day" | "week">("week");
  const [box, setBox] = useState<"general" | "bookings" | "archive">("general");
  return (
    <div className="flex-1 text-ink">
      <div className="mx-auto flex max-w-3xl flex-col gap-7 px-page pb-16">
        <PageTitle
          kicker="Tuesday 29 December"
          title="Good afternoon, Meredith"
          actions={
            <IconButton label="Inbox">
              <InboxIcon />
            </IconButton>
          }
        />

        <Redesign />

        <section id="tab-icons">
          <SectionHeader title="Tab Icons" />
          <Card className="flex flex-col gap-4 p-4">
            {[0, 1, 2, 3].map((sel) => (
              <nav key={sel} aria-label={`Example ${sel}`} className="grid grid-cols-4 border-t-[0.5px] border-separator bg-sidebar pt-2 pb-1">
                {[
                  ["Home", TabHomeIcon],
                  ["Calendar", TabCalendarIcon],
                  ["Patients", TabPatientsIcon],
                  ["Courses", TabCoursesIcon],
                ].map(([name, Icon], i) => {
                  const I = Icon as typeof TabHomeIcon;
                  return (
                    <span key={name as string} className={`flex flex-col items-center gap-0.5 text-tab ${i === sel ? "font-semibold text-link" : "text-ink-3"}`}>
                      <I selected={i === sel} />
                      {name as string}
                    </span>
                  );
                })}
              </nav>
            ))}
          </Card>
        </section>

        <section>
          <SectionHeader title="Colors" />
          <Card className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-6">
            {COLORS.map(([name, cls]) => (
              <div key={name} className="flex flex-col items-center gap-1">
                <span className={`h-10 w-10 rounded-full border border-separator ${cls}`} />
                <span className="text-caption text-ink-2">{name}</span>
              </div>
            ))}
          </Card>
        </section>

        <section>
          <SectionHeader title="Text Styles" />
          <Card className="flex flex-col gap-2 p-4">
            <p className="text-large-title">Large Title</p>
            <p className="text-title">Title: December 2026</p>
            <p className="text-section">Section</p>
            <p className="text-headline">Headline</p>
            <p className="text-body">Body: the main text of a row or a paragraph.</p>
            <p className="text-subhead text-ink-2">Subhead: secondary text</p>
            <p className="text-footnote text-ink-2">Footnote</p>
            <p className="text-caption text-ink-2">Caption · <span className="tabular-nums">09:00–10:30</span></p>
          </Card>
        </section>

        <section>
          <SectionHeader title="Buttons" />
          <Card className="flex flex-col gap-4 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="filled">Save</Button>
              <Button variant="tinted">Open Slots</Button>
              <Button variant="plain">See All</Button>
              <Button variant="destructive">Log Out of All Devices</Button>
              <Button variant="filled" disabled>Disabled</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="filled" size="small">Book</Button>
              <Button variant="tinted" size="small">+ Log</Button>
              <Button variant="plain" size="small">See All</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <BackButton href="/dev/ui" label="My Patients" />
              <IconButton label="Edit"><PencilIcon /></IconButton>
              <IconButton label="Find Similar" tone="tinted"><TwinsIcon /></IconButton>
              <IconButton label="Add Appointment" tone="filled"><CalendarIcon size={20} /></IconButton>
              <IconButton label="Delete" tone="danger"><TrashIcon /></IconButton>
            </div>
          </Card>
        </section>

        <section>
          <SectionHeader title="Switches" />
          <Card className="flex flex-col gap-3 p-4">
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }]}
              className="w-48"
            />
            <Segmented
              label="Inbox box"
              value={box}
              onChange={setBox}
              options={[
                { value: "general", label: "General" },
                { value: "bookings", label: "Bookings" },
                { value: "archive", label: "Archive" },
              ]}
            />
          </Card>
        </section>

        <section>
          <SectionHeader title="My Courses" action={<Button variant="plain" size="small">See All</Button>} />
          <Card>
            <div className="flex flex-col gap-2 p-4">
              <div className="flex justify-between text-body"><span>Endodontics</span><span className="text-ink-2 tabular-nums">6 / 10</span></div>
              <ProgressBar percent={60} label="Endodontics 60%" />
            </div>
            <div className="flex flex-col gap-2 border-t-[0.5px] border-separator p-4">
              <div className="flex justify-between text-body"><span>Periodontics</span><span className="text-ink-2 tabular-nums">2 / 8</span></div>
              <ProgressBar percent={25} label="Periodontics 25%" />
            </div>
          </Card>
        </section>

        <section>
          <SectionHeader title="Settings Rows" />
          <div className="flex flex-col gap-6">
            <Card>
              <CardRow icon={<ClockIcon size={16} />} tile="blue" label="My Devices" value="2" href="/dev/ui" />
              <CardRow icon={<InboxIcon size={16} />} tile="red" label="Notifications" value={<Pill tone="blue">On</Pill>} href="/dev/ui" />
              <CardRow icon={<BookIcon size={16} />} tile="orange" label="User Guide" detail="Every screen, step by step" href="/dev/ui" />
              <CardRow label="This Mac" value={<Pill>This Device</Pill>} />
            </Card>
            <Card>
              <CardRow label="Log Out of All Devices" danger onClick={() => {}} />
              <CardRow label="Delete My Account" danger onClick={() => {}} />
            </Card>
          </div>
        </section>

        <section>
          <SectionHeader title="Badges and Pills" />
          <Card className="flex flex-wrap items-center gap-3 p-4">
            <Badge count={3} label="3 unread" />
            <Badge count={128} label="128 unread" />
            <Pill>This Device</Pill>
            <Pill tone="blue">Main</Pill>
          </Card>
        </section>

        <section>
          <SectionHeader title="Form Fields" />
          <Card className="flex flex-col gap-4 p-4">
            <TextField label="Name" placeholder="Izzie Stevens" required />
            <TextField label="Phone" type="tel" placeholder="050-000-0000" />
            <SelectField label="Course" defaultValue="endo">
              <option value="endo">Endodontics</option>
              <option value="perio">Periodontics</option>
            </SelectField>
          </Card>
        </section>

        <section>
          <SectionHeader title="Empty State" />
          <Card>
            <EmptyState
              icon={<BookIcon />}
              title="No Courses Yet"
              text="Add your courses to track what each one requires."
              action={<Button variant="filled">Add Course</Button>}
            />
          </Card>
        </section>
      </div>
    </div>
  );
}
