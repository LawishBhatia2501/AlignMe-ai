import { useApp } from "@/hooks/useApp";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Switch } from "./ui/switch";
export default function SettingsPanel({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const { settings: s, setSettings: save } = useApp();
  const field = (
    key: "delay" | "interval" | "breakMinutes",
    title: string,
    opts: number[],
    unit: string,
  ) => (
    <label className="preference">
      {title}
      <select
        value={s[key]}
        onChange={(e) => save({ ...s, [key]: Number(e.target.value) })}
      >
        {opts.map((x) => (
          <option value={x} key={x}>
            {x ? x + " " + unit : "Off"}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="align-settings">
        <DialogTitle>Monitoring settings</DialogTitle>
        <DialogDescription>
          These choices apply immediately on this device.
        </DialogDescription>
        <label className="preference">
          Audio reminders{" "}
          <Switch
            id="audio-alerts"
            checked={s.audio}
            onCheckedChange={(audio) => save({ ...s, audio })}
          />
        </label>
        {field("delay", "Remind me after", [3, 5, 10, 20, 30], "sec")}
        {field(
          "interval",
          "Time between reminders",
          [10, 20, 30, 45, 60, 120],
          "sec",
        )}
        {field(
          "breakMinutes",
          "Movement breaks",
          [0, 15, 20, 30, 45, 60],
          "min",
        )}
        <label className="preference">
          Sensitivity{" "}
          <select
            value={s.sensitivity}
            onChange={(e) => save({ ...s, sensitivity: +e.target.value })}
          >
            <option value="1">Strict</option>
            <option value="2">Normal</option>
            <option value="3">Relaxed</option>
          </select>
        </label>
        <button className="cta" onClick={close}>
          Done
        </button>
      </DialogContent>
    </Dialog>
  );
}
