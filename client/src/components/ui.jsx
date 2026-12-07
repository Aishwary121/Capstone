import React, { useState, useEffect, useRef, useId } from "react";

import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  X,
  ShieldCheck,
  Inbox,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";

import { label, initials } from "../api";

export function Brand({ dark = false, compact = false }) {
  return (
    <div className={`brand ${dark ? "brand-light" : ""}`}>
      <span className="brand-mark">
        <ShieldCheck size={28} />
      </span>
      <div>
        <strong>TOURIST SAFETY</strong>
        {!compact && <small>Integrated Safety & Response Portal</small>}
      </div>
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  busy = false,
  ...props
}) {
  return (
    <button
      className={`btn btn-${variant} ${className}`}
      {...props}
      disabled={busy || props.disabled}
    >
      {busy && <LoaderCircle size={16} className="spin" />}
      {children}
    </button>
  );
}

export function Badge({ value, children }) {
  return (
    <span className={`badge badge-${String(value || "info").toLowerCase()}`}>
      {children || label(value)}
    </span>
  );
}

export function Avatar({ name, photo, size = "normal" }) {
  return photo ? (
    <img src={photo} alt={name} className={`avatar avatar-${size}`} />
  ) : (
    <span className={`avatar avatar-${size}`}>{initials(name)}</span>
  );
}

export function PageHeading({ eyebrow, title, description, actions }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className = "",
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function Field({ label: caption, hint, children, ...props }) {
  return (
    <label className="field">
      <span>{caption}</span>
      {children || <input {...props} />}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Select({ label: caption, options, ...props }) {
  return (
    <Field label={caption}>
      <select {...props}>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o} value={o}>
              {label(o)}
            </option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </Field>
  );
}

export function Notice({ children, type = "info" }) {
  return (
    <div className={`notice notice-${type}`}>
      <AlertCircle size={18} />
      <div>{children}</div>
    </div>
  );
}

export function Empty({
  title = "No records found",
  description = "Records will appear here when available.",
  children,
}) {
  return (
    <div className="empty">
      <Inbox size={30} />
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}

export function Loading() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={24} />
      <span>Loading your workspace...</span>
    </div>
  );
}

export function Stat({ label: caption, value, detail, icon: Icon, tone = "" }) {
  return (
    <div className={`stat ${tone}`}>
      <div className="stat-top">
        <span>{caption}</span>
        {Icon && <Icon size={20} />}
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef();
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, []);

  return (
    <dialog
      className={`modal ${wide ? "modal-wide" : ""}`}
      aria-labelledby={titleId}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Table({
  rows,
  columns,
  searchPlaceholder = "Search records...",
  searchable = true,
  pageSize = 8,
  emptyTitle = "No records found",
}) {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [sort, setSort] = useState(null);

  let filtered = rows.filter(
    (r) =>
      !search ||
      Object.values(r).some(
        (v) =>
          typeof v !== "object" &&
          String(v ?? "")
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
  );

  if (sort)
    filtered = [...filtered].sort(
      (a, b) =>
        String(a[sort.key] ?? "").localeCompare(
          String(b[sort.key] ?? ""),
          undefined,
          { numeric: true },
        ) * (sort.desc ? -1 : 1),
    );

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * pageSize, current * pageSize);

  return (
    <div className="data-table">
      {searchable && (
        <div className="table-tools">
          <div className="search-input">
            <Search size={17} />
            <input
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <span className="muted">{filtered.length} records</span>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>
                  {c.sortable === false ? (
                    c.title
                  ) : (
                    <button
                      onClick={() =>
                        setSort({
                          key: c.key,
                          desc: sort?.key === c.key && !sort.desc,
                        })
                      }
                    >
                      {c.title}
                      <ArrowUpDown size={12} />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={r.id ?? i}>
                {columns.map((c) => (
                  <td key={c.key}>
                    {c.render ? c.render(r) : (r[c.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!visible.length && <Empty title={emptyTitle} />}
      <div className="table-footer">
        <span>
          {filtered.length
            ? `${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, filtered.length)} of ${filtered.length}`
            : "0 records"}
        </span>
        <div className="actions">
          <button
            className="icon-button"
            aria-label="Previous page"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            {current} / {pages}
          </span>
          <button
            className="icon-button"
            aria-label="Next page"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Timeline({ items }) {
  return (
    <div className="timeline">
      {items.map((x, i) => (
        <div className="timeline-item" key={x.id || i}>
          <span className="timeline-dot" />
          <div>
            <div className="spread">
              <strong>{x.title || label(x.status)}</strong>
              <small>{x.time}</small>
            </div>
            <p>{x.note || x.message}</p>
            {x.author && <small>{x.author}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SubmitForm({
  onSubmit,
  children,
  submit = "Save changes",
  onCancel,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await onSubmit(new FormData(e.currentTarget));
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <Notice type="danger">{error}</Notice>}
      <div className="form-actions">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" busy={busy}>
          {submit}
        </Button>
      </div>
    </form>
  );
}
