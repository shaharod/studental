"use client";
/** Redesign 2: every shared part, in any palette (pick one at the top). Sample names are fictional. */
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { FieldGroup, FieldRow, PickRow } from "@/components/ui/field-row";
import { Icon, ICON_NAMES } from "@/components/ui/icons";
import { MenuButton, MenuItem } from "@/components/ui/menu";
import { Segmented } from "@/components/ui/segmented";
import { Window } from "@/components/ui/window";
import { appConfig } from "@/config/app.config";

export function Redesign() {
  const [role, setRole] = useState<"main" | "assistant" | "either">("main");
  const [course, setCourse] = useState<"endo" | "perio" | null>(null);
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(false);
  return (
    <section id="redesign" className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        {appConfig.appearance.palettes.map((p) => (
          <Button key={p.id} size="small" onClick={() => (document.documentElement.dataset.palette = p.id)}>{p.id}</Button>
        ))}
      </div>
      <SectionHeader title="Round Buttons and Menus" />
      <div className="flex items-center gap-2">
        <IconButton label="Inbox" size="large"><Icon name="inbox" size={22} /></IconButton>
        <MenuButton align="start" label="Show" icon="filter" kind="panel">{() => <p className="p-4 text-subhead">Choices</p>}</MenuButton>
        <MenuButton align="start" label="More" icon="more">
          {(close) => (<>
            <MenuItem icon="download" label="Export to Excel" onClick={close} />
            <MenuItem icon="trash" label="Delete Patient" danger onClick={close} />
          </>)}
        </MenuButton>
        <MenuButton align="start" label="Add" icon="plus" iconWeight={2.4}>
          {(close) => (<>
            <MenuItem round icon="calendarPlus" label="New Appointment" detail="With one of my patients" onClick={close} />
            <MenuItem round icon="clock" label="Open Slots" detail="Times when patients can come" onClick={close} />
          </>)}
        </MenuButton>
        <IconButton label="Delete" tone="dangerSoft"><Icon name="trash" /></IconButton>
        <Button variant="filled" onClick={() => setOpen(true)}>Open a Window</Button>
      </div>
      <SectionHeader title="Calendar Colors" />
      <div className="grid grid-cols-4 gap-2 text-caption font-semibold">
        <div className="h-11 rounded-event border-s-3 p-1.5" style={{ background: "var(--sd-appt)", borderColor: "var(--sd-appt-edge)", color: "var(--sd-appt-text)" }}>Filling</div>
        <div className="h-11 rounded-event border-[1.5px] p-1.5" style={{ background: "var(--sd-assist-bg)", borderColor: "var(--sd-assist-line)", color: "var(--sd-assist-line)" }}>Crown</div>
        <div className="h-11 rounded-event border-s-3 p-1.5" style={{ background: "var(--sd-bookable)", borderColor: "var(--sd-bookable-edge)", color: "var(--sd-bookable-text)" }}>Cristina</div>
        <div className="h-11 rounded-event" style={{ background: "var(--sd-only-me)" }} />
      </div>
      <SectionHeader title="Glass" />
      <div className="flex h-16 items-center justify-around rounded-card text-tab sd-glass">
        <span className="font-semibold text-nav-on">Home</span><span className="text-nav-ink">Calendar</span>
      </div>
      <SectionHeader title="Icons" />
      <Card className="grid grid-cols-6 gap-3 p-4 sm:grid-cols-10">
        {ICON_NAMES.map((n) => <span key={n} title={n} className="flex flex-col items-center gap-1 text-tab text-ink-2"><Icon name={n} />{n}</span>)}
      </Card>
      {open && (
        <Window title="Edit Requirement" onClose={() => setOpen(false)} done={{ label: "Save", onClick: () => setOpen(false) }} remove={{ label: "Delete", onClick: () => setOpen(false) }}>
          <MenuButton align="start" label="More in Window" icon="more">
            {(close) => (<>
              <MenuItem icon="globe" label="Language" value="English" expanded={sub} onClick={() => setSub((x) => !x)} />
              <MenuItem icon="trash" label="Delete" danger onClick={close} />
            </>)}
          </MenuButton>
          <FieldGroup note="Your partner sees the procedure only, never the name.">
            <FieldRow icon="tooth" label="Procedure"><input className="sd-plain-input" aria-label="Procedure" defaultValue="Composite" /></FieldRow>
            <PickRow icon="cap" label="Course" placeholder="Course" value={course} onPick={setCourse} options={[{ value: "endo", label: "Endodontics", detail: "6 / 10" }, { value: "perio", label: "Periodontics" }]} />
          </FieldGroup>
          <FieldGroup title="Counts when I'm">
            <Segmented label="Role" value={role} onChange={setRole} options={[{ value: "main", label: "Main", icon: "main" }, { value: "assistant", label: "Assistant", icon: "assistant" }, { value: "either", label: "Either", icon: "either" }]} />
          </FieldGroup>
        </Window>
      )}
    </section>
  );
}
