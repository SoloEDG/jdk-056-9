import type { ScreenSpec } from "../../../shared/screen";
import { HOOK_OPTIONS, READABLE_PATTERNS, type PatternKey } from "../model/rig";

export function RigPanel({
  spec,
  pattern,
  updateSpec,
  updatePattern,
}: {
  spec: ScreenSpec;
  pattern: PatternKey;
  updateSpec: (patch: Partial<ScreenSpec>) => void;
  updatePattern: (key: PatternKey) => void;
}) {
  return (
    <section>
      <h2>
        吊装参数 <span>{spec.hookColumns.length} 架吊点</span>
      </h2>
      <label>
        吊点编组
        <select
          aria-label="吊点编组"
          value={spec.hookColumns.join(",")}
          onChange={(event) => {
            const option = HOOK_OPTIONS.find((o) => o.columns.join(",") === event.target.value)!;
            updateSpec({ hookColumns: [...option.columns] });
          }}
        >
          {HOOK_OPTIONS.map((option) => (
            <option key={option.key} value={option.columns.join(",")}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        吊点高度 <output>{spec.hangHeight} m</output>
        <input
          aria-label="吊点高度"
          type="range"
          min="18"
          max="30"
          step="1"
          value={spec.hangHeight}
          onChange={(event) => updateSpec({ hangHeight: +event.target.value })}
        />
      </label>
      <label>
        吊线长度下限 <output>{spec.lineMin} m</output>
        <input
          aria-label="吊线长度下限"
          type="range"
          min="2"
          max="12"
          step="0.5"
          value={spec.lineMin}
          onChange={(event) => updateSpec({ lineMin: Math.min(+event.target.value, spec.lineMax - 0.5) })}
        />
      </label>
      <label>
        吊线长度上限 <output>{spec.lineMax} m</output>
        <input
          aria-label="吊线长度上限"
          type="range"
          min="4"
          max="18"
          step="0.5"
          value={spec.lineMax}
          onChange={(event) => updateSpec({ lineMax: Math.max(+event.target.value, spec.lineMin + 0.5) })}
        />
      </label>
      <label>
        幕面质量 <output>{spec.mass} kg</output>
        <input
          aria-label="幕面质量"
          type="range"
          min="40"
          max="220"
          step="10"
          value={spec.mass}
          onChange={(event) => updateSpec({ mass: +event.target.value })}
        />
      </label>
      <label>
        风速 <output>{spec.windSpeed} m/s</output>
        <input
          aria-label="风速"
          type="range"
          min="0"
          max="10"
          step="0.5"
          value={spec.windSpeed}
          onChange={(event) => updateSpec({ windSpeed: +event.target.value })}
        />
      </label>
      <label>
        风向 <output>{spec.windDirection}°</output>
        <input
          aria-label="风向"
          type="range"
          min="0"
          max="360"
          step="15"
          value={spec.windDirection}
          onChange={(event) => updateSpec({ windDirection: +event.target.value })}
        />
      </label>
      <label>
        最小真实间距 <output>{spec.clearance} m</output>
        <input
          aria-label="最小真实间距"
          type="range"
          min="1"
          max="5"
          step="0.2"
          value={spec.clearance}
          onChange={(event) => updateSpec({ clearance: +event.target.value })}
        />
      </label>
      <label>
        必须保住的可读灯纹
        <select
          aria-label="可读灯纹"
          value={pattern}
          onChange={(event) => updatePattern(event.target.value as PatternKey)}
        >
          {(Object.keys(READABLE_PATTERNS) as PatternKey[]).map((key) => (
            <option key={key} value={key}>
              {READABLE_PATTERNS[key].label}
            </option>
          ))}
        </select>
      </label>
      <p>灯格索引按 4×8 排列；被选中的灯格会在预监里描边，畸变时立即提示不可读。</p>
    </section>
  );
}
