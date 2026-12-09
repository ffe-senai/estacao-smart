"use client";

import type { ReactNode } from "react";
import { Lock, LockOpen, Moon, Settings, Sun, Volume2, VolumeX } from "lucide-react";
import { setMuted, useMuted } from "@/components/notifications";
import { setTheme, useShellTheme } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { LAYOUT_PRESETS } from "./layouts";
import { useWorkspace } from "./workspace-context";

/**
 * Engrenagem do cabeçalho: som dos alarmes, tema, modelos de layout e trava das janelas.
 * Com o som dos alarmes desligado ou o layout travado, a engrenagem mostra um ponto âmbar, para
 * que essas escolhas não passem despercebidas.
 */
export function SettingsMenu() {
    const muted = useMuted();
    const theme = useShellTheme();
    const { applyPreset, locked, setLocked } = useWorkspace();
    const notes = [muted && "som dos alarmes desligado", locked && "layout travado"].filter(Boolean);

    return (
        <Popover>
            <PopoverTrigger
                render={
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={notes.length ? `Configurações (${notes.join(", ")})` : "Configurações"}
                        className="relative"
                    />
                }
            >
                <Settings />
                {notes.length > 0 && (
                    <span
                        aria-hidden
                        className="absolute top-0.5 right-0.5 size-2 rounded-full bg-smart-status-warning"
                    />
                )}
            </PopoverTrigger>
            <PopoverContent align="end">
                <Section title="Alarmes">
                    <Switch
                        on={!muted}
                        onChange={(on) => setMuted(!on)}
                        icon={muted ? <VolumeX /> : <Volume2 />}
                        label="Som dos alarmes"
                        warn={muted}
                    />
                </Section>

                <Section title="Tema">
                    <div role="radiogroup" aria-label="Tema" className="grid grid-cols-2 gap-1.5">
                        <Choice selected={theme === "dark"} onSelect={() => setTheme("dark")} icon={<Moon />}>
                            Escuro
                        </Choice>
                        <Choice selected={theme === "light"} onSelect={() => setTheme("light")} icon={<Sun />}>
                            Claro
                        </Choice>
                    </div>
                </Section>

                <Section title="Layout das janelas">
                    <div className="grid grid-cols-2 gap-1.5">
                        {LAYOUT_PRESETS.map((preset) => {
                            const Icon = preset.icon;
                            return (
                                <Button
                                    key={preset.id}
                                    variant="outline"
                                    size="sm"
                                    title={preset.description}
                                    className="justify-start"
                                    onClick={() => applyPreset(preset.id)}
                                >
                                    <Icon /> {preset.label}
                                </Button>
                            );
                        })}
                    </div>
                    <Switch
                        on={locked}
                        onChange={setLocked}
                        icon={locked ? <Lock /> : <LockOpen />}
                        label="Travar layout"
                        hint="Impede arrastar, redimensionar e fechar janelas sem querer"
                        warn={locked}
                    />
                </Section>
            </PopoverContent>
        </Popover>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-1.5">
            <PopoverTitle render={<h3 />}>{title}</PopoverTitle>
            {children}
        </section>
    );
}

function Switch({
    on,
    onChange,
    icon,
    label,
    hint,
    warn,
}: {
    on: boolean;
    onChange: (on: boolean) => void;
    icon: ReactNode;
    label: string;
    hint?: string;
    warn?: boolean;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => onChange(!on)}
            className="flex w-full items-center gap-2.5 rounded-(--smart-radius-sm) border border-smart-border-color bg-smart-bg-input px-2.5 py-2 text-left hover:border-smart-border-focus focus-visible:outline-2 focus-visible:outline-smart-border-focus [&_svg]:size-4 [&_svg]:shrink-0"
        >
            <span className={cn("text-smart-text-secondary", warn && "text-smart-status-warning")}>{icon}</span>
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm">{label}</span>
                {hint && <span className="text-xs text-smart-text-muted">{hint}</span>}
            </span>
            <span
                aria-hidden
                className={cn(
                    "relative h-5 w-9 shrink-0 rounded-full border border-smart-border-color bg-smart-bg-surface transition-colors",
                    on && "border-smart-accent-primary bg-smart-accent-primary",
                )}
            >
                <span
                    className={cn(
                        "absolute top-0.5 left-0.5 size-3.5 rounded-full bg-smart-text-secondary transition-transform",
                        on && "translate-x-4 bg-white",
                    )}
                />
            </span>
        </button>
    );
}

function Choice({
    selected,
    onSelect,
    icon,
    children,
}: {
    selected: boolean;
    onSelect: () => void;
    icon: ReactNode;
    children: ReactNode;
}) {
    return (
        <Button
            role="radio"
            aria-checked={selected}
            variant={selected ? "secondary" : "ghost"}
            size="sm"
            className={cn("justify-start", selected && "border-smart-border-focus")}
            onClick={onSelect}
        >
            {icon} {children}
        </Button>
    );
}
