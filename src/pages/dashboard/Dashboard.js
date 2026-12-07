import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { MdCalendarToday } from "react-icons/md";
import FilterSelect from "../../components/Atoms/FilterSelect/FilterSelect";
import {
  DataTable,
  DateRangePickerModal,
  OrderLink,
} from "../../components/Shared";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getDashboardOverview } from "../../Redux/adminCoreSlice";
import Cards from "../../components/Cards/Cards";
import { formatDateTime12Hour, formatLabel } from "../../utils/formatters";
import { GoldDateRangeCalendar } from "../../components/Shared/FilterBar";
import Loader from "../../components/Loader/Loader";
import TransparentButton from "../../components/Atoms/buttons/TransParentButton";

const EMPTY_PERFORMANCE = [
  { label: "Mon", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Tue", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Wed", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Thu", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Fri", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Sat", value: 0, revenue: 0, averageOrderValue: 0 },
  { label: "Sun", value: 0, revenue: 0, averageOrderValue: 0 },
];

const RANGE_OPTIONS = [
  { label: "Today", value: "today" },
  { label: "Last Week", value: "last_week" },
  { label: "Last Month", value: "last_month" },
  { label: "This Year", value: "year" },
  { label: "Custom Range", value: "custom" },
];

const CHART_OPTIONS = [
  { label: "Performance", value: "performance" },
  { label: "Top Products", value: "top_products" },
  { label: "Recent Orders", value: "recent_orders" },
];

const integerFormatter = new Intl.NumberFormat("en-IN");
const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const monthFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
});
const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CLASS_ADMIN_CARD = "admin-card";
const CLASS_ADMIN_GOLD_BUTTON =
  "inline-flex min-h-7 items-center justify-center rounded border border-[var(--admin-gold)] bg-[#fff8e6] px-3 text-[11px] font-semibold text-[var(--admin-gold-dark)] transition hover:bg-[#fff3cc] focus:outline-none focus:ring-2 focus:ring-[var(--admin-gold)]";
const CLASS_TABLE_ROW =
  "border-b border-[#f0e8dc] last:border-0 hover:bg-[var(--admin-surface-soft)]";
const CLASS_TABLE_BODY = "text-[12px] text-slate-600";
const CLASS_TABLE_HEADER = "admin-table-head font-inter text-[12px]";
const CLASS_MUTED_TEXT = "text-xs text-[var(--admin-muted)]";
const CLASS_PAGE_TITLE =
  "text-[18px] font-inter font-bold text-[var(--admin-ink)]";
const CLASS_SECTION_TITLE =
  "text-[17px] font-inter font-bold text-[var(--admin-ink)]";
const CLASS_TABLE_ACTION =
  "inline-flex min-h-7 items-center justify-center rounded border border-[var(--admin-gold)] bg-[#fff8e6] px-3 text-[11px] font-semibold text-[var(--admin-gold-dark)] transition  focus:outline-none focus:ring-1 focus:ring-[var(--admin-gold)]";
const CLASS_DROPDOWN_BUTTON =
  "flex min-h-8 w-full items-center justify-between gap-2 rounded px-3 text-xs font-semibold transition bg-[#FFFDF8] border border-sidebarGold/60";
const CLASS_DROPDOWN_OPTION =
  "block w-full px-3 py-2 text-left text-xs font-semibold transition";
const CLASS_CALENDAR_BUTTON =
  "flex h-8 w-8 items-center justify-center rounded border border-[var(--admin-gold)] bg-[#fff8e6] text-sm font-bold text-[var(--admin-gold-dark)] hover:bg-[#fff3cc]";
const CLASS_CANCEL_BUTTON =
  "inline-flex min-h-8 items-center justify-center rounded border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
const CLASS_APPLY_BUTTON =
  "inline-flex min-h-8 min-w-[86px] items-center justify-center rounded border border-[var(--admin-gold)] bg-[#fff8e6] px-3 text-xs font-semibold text-[var(--admin-gold-dark)] transition hover:bg-[#fff3cc] focus:outline-none focus:ring-2 focus:ring-[var(--admin-gold)] disabled:cursor-not-allowed disabled:opacity-70";
const CLASS_TABLE_HEADER_CELL = "px-4 py-3 font-semibold";
const CLASS_TABLE_HEADER_PRODUCT_CELL = "px-5 py-3 font-semibold";
const CLASS_TABLE_CELL = "px-4 py-3";
const CLASS_TABLE_PRODUCT_CELL = "px-5 py-3";
const CLASS_TABLE_INDEX_CELL = "px-4 py-3 text-start tabular-nums";
const CLASS_TABLE_PRODUCT_TEXT = "px-5 py-3 font-medium text-slate-700";
const CLASS_PRODUCT_LINK =
  "block w-[350px] max-w-[420px] truncate font-semibold text-[var(--admin-ink)] transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-blue)]";
const CLASS_STATUS_BADGE =
  "inline-flex rounded-full border px-2 py-1 text-[9px] font-semibold capitalize";
const CLASS_CARD_HEADER =
  "flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-4";
const CLASS_LEGEND_TEXT = "text-[11px] font-medium text-[var(--admin-muted)]";

const asNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const toInputDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getRangeDates = (range) => {
  const today = new Date();
  const end = new Date(today);
  const start = new Date(today);
  const day = today.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;

  if (range === "last_week") {
    start.setDate(today.getDate() + mondayOffset - 7);
    end.setTime(start.getTime());
    end.setDate(start.getDate() + 6);
  } else if (range === "last_month") {
    start.setMonth(today.getMonth() - 1, 1);
    end.setMonth(today.getMonth(), 0);
  } else if (range === "year") {
    start.setMonth(0, 1);
  } else if (range === "today") {
    start.setTime(today.getTime());
  }

  return {
    fromDate: toInputDate(start),
    toDate: toInputDate(end),
  };
};

const parseInputDate = (value) => {
  if (!value) return null;
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

const getDashboardGranularity = (range, dates) => {
  if (range === "year") return "month";
  if (range === "today") return "hour";
  if (range !== "custom") return "day";

  const start = parseInputDate(dates?.fromDate);
  const end = parseInputDate(dates?.toDate);
  if (!start || !end) return "day";

  const days = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  if (days > 93) return "month";
  if (days > 31) return "week";
  return "day";
};

const addMonths = (date, amount) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + amount, 1);
  return next;
};

const buildCalendarDays = (viewDate) => {
  const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - monthStart.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return {
      date,
      value: toInputDate(date),
      day: date.getDate(),
      isCurrentMonth: date.getMonth() === viewDate.getMonth(),
    };
  });
};

const isBetweenDates = (value, start, end) =>
  Boolean(start && end && value >= start && value <= end);

const formatNumber = (value) => integerFormatter.format(asNumber(value));
const formatCurrency = (value) => currencyFormatter.format(asNumber(value));
const formatTrend = (value) => {
  const number = asNumber(value);
  return `${number > 0 ? "+" : ""}${number}%`;
};
const isNegativeTrend = (value) => asNumber(value) < 0;

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const formatRangeLabel = ({ fromDate, toDate } = {}) => {
  if (!fromDate || !toDate) return "Custom Range";
  return `${formatDate(fromDate)} - ${formatDate(toDate)}`;
};

const withQuery = (path, params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  return query ? `${path}?${query}` : path;
};

const statusStyle = (status = "") => {
  const nextStatus = String(status).toLowerCase();
  if (
    ["delivered", "paid", "shipped", "captured", "completed"].includes(
      nextStatus,
    )
  ) {
    return "border-emerald-100 bg-emerald-50 text-emerald-700";
  }
  if (["cancelled", "failed", "rejected", "returned"].includes(nextStatus)) {
    return "border-red-100 bg-red-50 text-red-600";
  }
  return "border-amber-100 bg-amber-50 text-amber-600";
};

const chartAxisFormatter = new Intl.NumberFormat("en-IN", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const STATUS_COLORS = {
  payment_failed: "#0DB35B",
  confirmed: "#D6A323",
  fulfilled: "#1F1B5F",
  return_approved: "#FF453D",
  delivered: "#527A32",
  processing: "#EA7514",
  shipped: "#2878C8",
  cancelled: "#A13BA8",
  returned: "#24B8C3",
  pending: "#7A6C59",
  pending_payment: "#64748B",
  placed: "#B64D70",
  packed: "#7255C5",
  refunded: "#087F80",
  partially_refunded: "#B06D38",
};

const RoundedDashboardBar = ({ x, y, width, height, fill, shadowId }) => {
  if (!height || height <= 0) return null;

  const barWidth = Math.min(width, 14);
  const radius = barWidth / 2;
  const offsetX = x + (width - barWidth) / 2;

  return (
    <rect
      x={offsetX}
      y={y}
      width={barWidth}
      height={height}
      rx={radius}
      ry={radius}
      fill={fill}
      filter={shadowId ? `url(#${shadowId})` : undefined}
    />
  );
};

function EmptyTableRow({ colSpan, children }) {
  return (
    <tr>
      <td
        className="px-4 py-10 text-center text-xs text-slate-400"
        colSpan={colSpan}
      >
        {children}
      </td>
    </tr>
  );
}

function GoldDropdown({
  icon,
  options,
  value,
  onChange,
  className = "",
  displayLabel,
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);
  const selected =
    options.find((option) => option.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (!dropdownRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div
      ref={dropdownRef}
      className={`relative w-full sm:w-[170px] ${className}`}
    >
      <button
        type="button"
        className={CLASS_DROPDOWN_BUTTON}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon}
          <span className="truncate">{displayLabel || selected?.label}</span>
        </span>
        <span className="text-[10px] leading-none">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-full overflow-hidden rounded-md bg-white  py-1 shadow-lg">
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                className={`${CLASS_DROPDOWN_OPTION} ${
                  isSelected ? "bg-darkInk text-white" : "  hover:bg-[#EEF3FF]"
                }`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [range, setRange] = useState("year");
  const [dateFilters, setDateFilters] = useState(() => getRangeDates("year"));
  const [customDates, setCustomDates] = useState(() => getRangeDates("year"));
  const [customCalendarViewDate, setCustomCalendarViewDate] = useState(
    () => new Date(),
  );
  const [customPickerOpen, setCustomPickerOpen] = useState(false);
  const [customApplying, setCustomApplying] = useState(false);
  const closeCustomPickerAfterLoadRef = useRef(false);
  const [chartView, setChartView] = useState("performance");
  const dashboardState = useSelector(
    (state) => state.adminCore?.dashboardOverviewData,
  );
  const isLoading = useSelector((state) => state.adminCore?.loading);
  const hasDashboardResponse = Boolean(
    dashboardState?.normalized?.data || dashboardState?.data?.data,
  );

  const isDashboardLoading = isLoading || !hasDashboardResponse;

  const overview = useMemo(
    () => dashboardState?.normalized?.data || dashboardState?.data?.data || {},
    [dashboardState],
  );

  useEffect(() => {
    let active = true;
    const granularity = getDashboardGranularity(range, dateFilters);
    dispatch(getDashboardOverview({ ...dateFilters, granularity })).finally(
      () => {
        if (active && closeCustomPickerAfterLoadRef.current) {
          closeCustomPickerAfterLoadRef.current = false;
          setCustomApplying(false);
          setCustomPickerOpen(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [dateFilters, dispatch, range]);

  const handleRangeChange = (nextRange) => {
    if (nextRange === "custom") {
      setCustomDates(dateFilters);
      setCustomCalendarViewDate(new Date());
      setCustomPickerOpen(true);
      return;
    }

    const nextDates = getRangeDates(nextRange);
    setRange(nextRange);
    setDateFilters(nextDates);
    setCustomDates(nextDates);
    setCustomCalendarViewDate(new Date());
  };

  const handleCustomCalendarSelect = (value) => {
    const selectedDate = parseInputDate(value);
    if (!selectedDate || value > toInputDate(new Date())) return;

    setCustomCalendarViewDate(selectedDate);
    setCustomDates((current) => {
      if (!current.fromDate || current.toDate) {
        return { fromDate: value, toDate: "" };
      }

      if (value < current.fromDate) {
        return { fromDate: value, toDate: current.fromDate };
      }

      return { ...current, toDate: value };
    });
  };

  const applyCustomDateRange = () => {
    if (!customDates.fromDate || !customDates.toDate) return;
    const todayValue = toInputDate(new Date());
    if (customDates.fromDate > todayValue || customDates.toDate > todayValue) {
      return;
    }
    const fromTime = new Date(customDates.fromDate).getTime();
    const toTime = new Date(customDates.toDate).getTime();
    if (Number.isNaN(fromTime) || Number.isNaN(toTime)) return;

    const nextDates =
      fromTime <= toTime
        ? customDates
        : { fromDate: customDates.toDate, toDate: customDates.fromDate };
    setCustomDates(nextDates);
    setRange("custom");
    setCustomApplying(true);
    closeCustomPickerAfterLoadRef.current = true;

    if (
      nextDates.fromDate === dateFilters.fromDate &&
      nextDates.toDate === dateFilters.toDate
    ) {
      dispatch(getDashboardOverview(nextDates)).finally(() => {
        closeCustomPickerAfterLoadRef.current = false;
        setCustomApplying(false);
        setCustomPickerOpen(false);
      });
      return;
    }

    setDateFilters(nextDates);
  };

  const closeCustomPicker = () => {
    if (customApplying) return;
    setCustomPickerOpen(false);
    if (range !== "custom") {
      setCustomDates(dateFilters);
    }
  };

  const metrics = useMemo(() => {
    const sellerMetrics = overview?.metrics || {};
    const commerce = overview?.commerce || {};
    const payouts = overview?.payouts || {};
    const trends = overview?.trends || {};

    return [
      {
        icon: "/icons/shopping.png",
        iconBg: "#04258633",
        iconColor: "#0f4bb3",
        label: "Total Orders",
        route: withQuery("/app/orders", {
          fromDate: dateFilters.fromDate,
          toDate: dateFilters.toDate,
        }),
        value: formatNumber(sellerMetrics.totalOrders ?? commerce.totalOrders),
        // helper: "vs last month",
        // trend: formatTrend(trends.totalOrders),
        trendNegative: isNegativeTrend(trends.totalOrders),
      },
      {
        icon: "/icons/revenue.png",
        iconBg: "#cce8c9",
        iconColor: "#1d9b50",
        label: "Total Revenue ( GMV )",
        route: withQuery("/app/reports-sales", {
          fromDate: dateFilters.fromDate,
          toDate: dateFilters.toDate,
        }),
        value: formatCurrency(sellerMetrics.gmv ?? commerce.gmv),
        // helper: "vs last month",
        // trend: formatTrend(trends.gmv),
        trendNegative: isNegativeTrend(trends.gmv),
      },
      {
        icon: "/icons/order.png",
        iconBg: "#e3d4ff",
        iconColor: "#8d5cf6",
        label: "Orders Today",
        route: withQuery("/app/orders", getRangeDates("today")),
        value: formatNumber(
          sellerMetrics.ordersToday ??
            commerce.ordersToday ??
            overview.ordersToday,
        ),
        // helper: "today",
      },
      {
        icon: "/icons/sold.png",
        iconBg: "#ffe5b5",
        iconColor: "#f5a300",
        label: "Units Sold",
        route: withQuery("/app/reports-products", {
          fromDate: dateFilters.fromDate,
          toDate: dateFilters.toDate,
        }),
        value: formatNumber(
          sellerMetrics.unitsSold ?? commerce.unitsSold ?? overview.unitsSold,
        ),
        // helper: "from order items",
      },
      {
        icon: "/icons/pending.png",
        iconBg: "#ffd4d2",
        iconColor: "#ff4b55",
        label: "Pending Payouts",
        route: withQuery("/app/seller-payouts", { status: "pending" }),
        value: formatCurrency(
          sellerMetrics.pendingPayouts ??
            payouts.pendingAmount ??
            overview.pendingPayouts,
        ),
        // helper: "pending amount",
        warning: true,
      },
      {
        icon: "/icons/return.png",
        iconBg: "#bfeee8",
        iconColor: "#16b8af",
        label: "Returned Orders",
        route: withQuery("/app/returns", {
          fromDate: dateFilters.fromDate,
          toDate: dateFilters.toDate,
        }),
        value: formatNumber(
          sellerMetrics.returnedOrders ??
            commerce.returnedOrders ??
            overview.returnedOrders,
        ),
        // helper: "vs last month",
        // trend: formatTrend(trends.returnedOrders),
        trendNegative: isNegativeTrend(trends.returnedOrders),
      },
    ];
  }, [dateFilters.fromDate, dateFilters.toDate, overview]);

  const recentOrders = useMemo(
    () =>
      Array.isArray(overview?.recentOrders)
        ? overview.recentOrders.slice(0, 5)
        : [],
    [overview],
  );

  const performanceData = useMemo(() => {
    const source =
      overview?.orderPerformance ||
      overview?.ordersPerformance ||
      overview?.salesTrend;
    if (
      (!Array.isArray(source) || source.length === 0) &&
      range !== "year" &&
      range !== "custom"
    ) {
      if (!recentOrders.length) return EMPTY_PERFORMANCE;

      const weekdayCounts = recentOrders.reduce((acc, order) => {
        const rawDate = order.created_at || order.createdAt || order.date;
        const date = rawDate ? new Date(rawDate) : null;
        if (!date || Number.isNaN(date.getTime())) return acc;
        const label = date.toLocaleDateString("en-IN", { weekday: "short" });
        acc[label] = (acc[label] || 0) + 1;
        return acc;
      }, {});

      return EMPTY_PERFORMANCE.map((item) => ({
        ...item,
        value: weekdayCounts[item.label] || 0,
      }));
    }

    const sourceRows = Array.isArray(source) ? source : [];
    const selectedDates = {
      fromDate: dateFilters.fromDate,
      toDate: dateFilters.toDate,
    };
    const customStart = parseInputDate(selectedDates.fromDate);
    const customEnd = parseInputDate(selectedDates.toDate);
    const customGranularity = getDashboardGranularity(range, selectedDates);
    const getCustomBucketDate = (date) => {
      const bucketDate = new Date(date);
      if (customGranularity === "month") {
        bucketDate.setDate(1);
      } else if (customGranularity === "week" && customStart) {
        const daysFromStart = Math.floor(
          (bucketDate.getTime() - customStart.getTime()) / 86400000,
        );
        bucketDate.setTime(customStart.getTime());
        bucketDate.setDate(
          customStart.getDate() + Math.floor(daysFromStart / 7) * 7,
        );
      }
      return bucketDate;
    };
    const getCustomBucketLabel = (date) => {
      const bucketDate = getCustomBucketDate(date);
      return bucketDate.toLocaleDateString("en-IN", {
        day: customGranularity === "month" ? undefined : "2-digit",
        month: "short",
        year: customGranularity === "month" ? "2-digit" : undefined,
      });
    };

    const groupedData = new Map();
    let hasYearBuckets = false;
    let hasCustomBuckets = false;

    sourceRows.forEach((item, index) => {
      const suppliedLabel = String(item.label || item.name || "");
      const rawDate =
        item.date ||
        item.created_at ||
        item.createdAt ||
        item.timestamp ||
        (/^\d{4}[-/]\d{1,2}/.test(suppliedLabel) ? suppliedLabel : null);
      const parsedDate =
        rawDate && (typeof rawDate === "number" || /\d/.test(String(rawDate)))
          ? new Date(rawDate)
          : null;
      const hasValidDate = parsedDate && !Number.isNaN(parsedDate.getTime());

      let label = item.label || item.name || `Day ${index + 1}`;
      if (hasValidDate) {
        if (range === "year") {
          label = parsedDate.toLocaleDateString("en-IN", { month: "short" });
          hasYearBuckets = true;
        } else if (range === "today") {
          label = parsedDate.toLocaleTimeString("en-IN", {
            hour: "numeric",
            hour12: true,
          });
        } else if (range === "last_week") {
          label = parsedDate.toLocaleDateString("en-IN", {
            weekday: "short",
          });
        } else if (range === "custom") {
          label = getCustomBucketLabel(parsedDate);
          hasCustomBuckets = true;
        } else {
          label = parsedDate.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          });
        }
      } else if (range === "year") {
        const normalizedMonth = MONTH_LABELS.find((month) =>
          suppliedLabel.toLowerCase().startsWith(month.toLowerCase()),
        );
        if (normalizedMonth) {
          label = normalizedMonth;
          hasYearBuckets = true;
        }
      }

      const value = asNumber(
        item.value ?? item.orders ?? item.totalOrders ?? item.total,
      );
      const revenue = asNumber(item.revenue ?? item.gmv ?? item.totalRevenue);
      const averageOrderValue = asNumber(
        item.averageOrderValue ?? item.aov ?? revenue / Math.max(value, 1),
      );
      const current = groupedData.get(label) || {
        label,
        value: 0,
        revenue: 0,
        averageOrderValue: 0,
        pointCount: 0,
      };

      groupedData.set(label, {
        ...current,
        value: current.value + value,
        revenue: current.revenue + revenue,
        averageOrderValue: current.averageOrderValue + averageOrderValue,
        pointCount: current.pointCount + 1,
      });
    });

    const groupedRows = Array.from(groupedData.values()).map(
      ({ pointCount, ...item }) => ({
        ...item,
        averageOrderValue: pointCount ? item.averageOrderValue / pointCount : 0,
      }),
    );

    if (range === "custom" && customStart && customEnd) {
      const customRows = new Map();
      if (hasCustomBuckets) {
        groupedRows.forEach((item) => customRows.set(item.label, item));
      } else {
        recentOrders.forEach((order) => {
          const rawDate = order.created_at || order.createdAt || order.date;
          const date = rawDate ? new Date(rawDate) : null;
          if (
            !date ||
            Number.isNaN(date.getTime()) ||
            date < customStart ||
            date > new Date(customEnd.getTime() + 86400000 - 1)
          ) {
            return;
          }

          const label = getCustomBucketLabel(date);
          const revenue = asNumber(
            order.seller_order_total ??
              order.payable_amount ??
              order.totalAmount ??
              order.total,
          );
          const current = customRows.get(label) || {
            label,
            value: 0,
            revenue: 0,
            averageOrderValue: 0,
          };
          const nextValue = current.value + 1;
          const nextRevenue = current.revenue + revenue;
          customRows.set(label, {
            label,
            value: nextValue,
            revenue: nextRevenue,
            averageOrderValue: nextRevenue / nextValue,
          });
        });
      }

      const buckets = [];
      const cursor = getCustomBucketDate(customStart);
      while (cursor <= customEnd) {
        buckets.push(getCustomBucketLabel(cursor));
        if (customGranularity === "month") {
          cursor.setMonth(cursor.getMonth() + 1, 1);
        } else {
          cursor.setDate(
            cursor.getDate() + (customGranularity === "week" ? 7 : 1),
          );
        }
      }

      return buckets.map(
        (label) =>
          customRows.get(label) || {
            label,
            value: 0,
            revenue: 0,
            averageOrderValue: 0,
          },
      );
    }

    if (range !== "year") return groupedRows;

    const yearlyRows = new Map();
    if (hasYearBuckets) {
      groupedRows.forEach((item) => yearlyRows.set(item.label, item));
    } else {
      recentOrders.forEach((order) => {
        const rawDate = order.created_at || order.createdAt || order.date;
        const date = rawDate ? new Date(rawDate) : null;
        if (!date || Number.isNaN(date.getTime())) return;

        const label = MONTH_LABELS[date.getMonth()];
        const value = 1;
        const revenue = asNumber(
          order.seller_order_total ??
            order.payable_amount ??
            order.totalAmount ??
            order.total,
        );
        const current = yearlyRows.get(label) || {
          label,
          value: 0,
          revenue: 0,
          averageOrderValue: 0,
        };
        const nextValue = current.value + value;
        const nextRevenue = current.revenue + revenue;
        yearlyRows.set(label, {
          label,
          value: nextValue,
          revenue: nextRevenue,
          averageOrderValue: nextRevenue / nextValue,
        });
      });
    }

    return MONTH_LABELS.map(
      (label) =>
        yearlyRows.get(label) || {
          label,
          value: 0,
          revenue: 0,
          averageOrderValue: 0,
        },
    );
  }, [dateFilters.fromDate, dateFilters.toDate, overview, range, recentOrders]);

  const topProducts = useMemo(
    () =>
      Array.isArray(overview?.topProducts)
        ? overview.topProducts
            .filter((product) => Boolean(product?.name || product?.title))
            .slice(0, 5)
        : [],
    [overview],
  );
  const topProductChartData = useMemo(
    () =>
      topProducts.slice(0, 8).map((product) => ({
        label: String(product.name || product.title || "Product").slice(0, 18),
        orders: asNumber(product.units_sold ?? product.unitsSold),
        revenue: asNumber(product.revenue),
      })),
    [topProducts],
  );
  const recentOrderChartData = useMemo(
    () =>
      recentOrders.slice(0, 8).map((order, index) => ({
        label:
          order.orderNumber ||
          order.order_number ||
          `#${String(order.id || order._id || index + 1).slice(0, 6)}`,
        revenue: asNumber(
          order.seller_order_total ??
            order.payable_amount ??
            order.totalAmount ??
            order.total,
        ),
        orders: 1,
      })),
    [recentOrders],
  );
  const activeChartData = useMemo(() => {
    if (chartView === "top_products") return topProductChartData;
    if (chartView === "recent_orders") return recentOrderChartData;
    return performanceData;
  }, [chartView, performanceData, recentOrderChartData, topProductChartData]);
  const chartRenderKey = `${chartView}:${dateFilters.fromDate}:${dateFilters.toDate}`;
  const hasActiveChartData = activeChartData.some(
    (item) =>
      item.value > 0 ||
      item.orders > 0 ||
      item.revenue > 0 ||
      item.averageOrderValue > 0,
  );
  const statusRows = useMemo(() => {
    const source = overview?.orderStatus || overview?.statusBreakdown;
    if (Array.isArray(source) && source.length) {
      return source.map((row) => {
        const name = String(row.name || row.status || "pending")
          .toLowerCase()
          .replace(/\s+/g, "_");
        return {
          name,
          label: row.label || name.replace(/_/g, " "),
          value: asNumber(row.value ?? row.total ?? row.count),
          color: STATUS_COLORS[name] || row.color || STATUS_COLORS.pending,
        };
      });
    }

    const counts = recentOrders.reduce((acc, order) => {
      const key = String(order.status || order.paymentStatus || "Pending")
        .toLowerCase()
        .replace(/\s+/g, "_");
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const rows = Object.entries(counts).map(([name, value]) => ({
      name,
      label: name.replace(/_/g, " "),
      value,
      color: STATUS_COLORS[name] || STATUS_COLORS.pending,
    }));
    return rows;
  }, [overview, recentOrders]);
  const statusTotal = statusRows.reduce((sum, row) => sum + row.value, 0);
  const selectedRangeOption = useMemo(() => {
    const option = RANGE_OPTIONS.find((item) => item.value === range) || null;
    if (!option || range !== "custom") return option;

    return {
      ...option,
      label: formatRangeLabel(dateFilters),
    };
  }, [dateFilters, range]);

  const topProductsColumns = [
    {
      key: "index",
      label: "S. No.",
      render: (_, __, index) => `${index + 1}.`,
    },
    {
      key: "product",
      label: "Product",
      render: (_, product) => {
        const productId =
          product?.product_id ||
          product?.productId ||
          product?._id ||
          product?.id;

        const productName =
          product?.name || product?.title || "Untitled product";

        return productId ? (
          <Link
            to={`/app/product-catalog/view/${productId}`}
            className={CLASS_PRODUCT_LINK}
            title={productName}
          >
            {productName}
          </Link>
        ) : (
          <span
            className="block w-[220px] max-w-[220px] truncate"
            title={productName}
          >
            {productName}
          </span>
        );
      },
    },
    {
      key: "unitsSold",
      label: "Units Sold",
      headerClassName: "text-center",
      render: (_, product) => (
        <span className="block w-full text-center">
          {formatNumber(product?.units_sold ?? product?.unitsSold)}
        </span>
      ),
    },
    {
      key: "revenue",
      label: "Revenue",
      render: (_, product) => formatCurrency(product?.revenue),
    },
  ];

  const recentOrdersColumns = [
    {
      key: "index",
      label: "S. No.",
      render: (_, __, index) => `${index + 1}.`,
    },
    {
      key: "orderId",
      label: "Order ID",
      render: (_, order) => {
        const orderId =
          order?._id ||
          order?.id ||
          order?.orderId ||
          order?.order_id ||
          order?.order_no;

        const orderNumber =
          order?.orderNumber ||
          order?.order_number ||
          order?.order_no ||
          String(orderId || "-").slice(0, 10);

        return (
          <OrderLink
            orderId={orderId}
            orderNumber={orderNumber}
            className="font-semibold"
          />
        );
      },
    },
    {
      key: "customer",
      label: "Customer",
      render: (_, order) =>
        formatLabel(
          order?.customerName ||
            order?.customer ||
            order?.buyer_id ||
            order?.buyerId ||
            "-",
        ),
    },
    {
      key: "amount",
      label: "Amount",
      render: (_, order) =>
        formatCurrency(
          order?.seller_order_total ??
            order?.payable_amount ??
            order?.totalAmount ??
            order?.total,
        ),
    },
    {
      key: "status",
      label: "Status",
      render: (_, order) => {
        const status = order?.status || order?.paymentStatus || "Pending";

        return (
          <span className={`${CLASS_STATUS_BADGE} ${statusStyle(status)}`}>
            {formatLabel(status)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="admin-page min-h-screen">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className={CLASS_PAGE_TITLE}>Merchant Insights</h1>
        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          <div className="w-full  sm:w-[190px]">
            <FilterSelect
              options={RANGE_OPTIONS}
              value={selectedRangeOption}
              onChange={(opt) => opt && handleRangeChange(opt.value)}
              placeholder="Select date range"
              isSearchable={false}
              isClearable={false}
            />
          </div>
          <div className="w-full sm:w-[180px]">
            <FilterSelect
              options={CHART_OPTIONS}
              value={CHART_OPTIONS.find((o) => o.value === chartView) || null}
              onChange={(opt) => opt && setChartView(opt.value)}
              placeholder="Select chart view"
              isSearchable={false}
              isClearable={false}
            />
          </div>
        </div>
      </div>

      <DateRangePickerModal
        open={customPickerOpen}
        onClose={closeCustomPicker}
        title="Select Date Range"
        subtitle="Dashboard data will update after apply."
        loading={customApplying}
      >
        <GoldDateRangeCalendar
          dates={customDates}
          viewDate={customCalendarViewDate}
          onViewDateChange={setCustomCalendarViewDate}
          onSelectDate={handleCustomCalendarSelect}
          onApply={applyCustomDateRange}
          onCancel={closeCustomPicker}
          loading={customApplying}
          className="shadow-none"
          onClear={() =>
            setCustomDates({
              fromDate: "",
              toDate: "",
            })
          }
        />
      </DateRangePickerModal>

      {/* Cards UI */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {metrics.map((metric) => (
          <Cards
            key={metric.label}
            {...metric}
            onClick={() => navigate(metric.route)}
          />
        ))}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(280px,0.95fr)]">
        {/* Performance Overview */}
        <section className={`${CLASS_ADMIN_CARD} p-5`}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--admin-line)] pb-3">
            <div>
              <h2 className={CLASS_SECTION_TITLE}>Performance Overview</h2>
            </div>
          </div>

          <div
            className={`mb-4 flex flex-wrap items-center gap-5 ${CLASS_LEGEND_TEXT}`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--admin-success)]" />
              {chartView === "performance" ? "Order" : "Units / Orders"}
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--admin-gold)]" />
              Revenue
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--admin-navy)]" />
              Average Order Value
            </span>
          </div>

          <div className="relative h-[270px] w-full text-xs">
            {isDashboardLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader fullScreen={false} size="h-8 w-8" />
              </div>
            ) : hasActiveChartData ? (
              <ResponsiveContainer
                key={chartRenderKey}
                width="100%"
                height="100%"
              >
                {chartView === "performance" ? (
                  <AreaChart
                    data={activeChartData}
                    margin={{
                      top: 10,
                      right: 12,
                      left: 8,
                      bottom: 0,
                    }}
                  >
                    <defs>
                      <linearGradient
                        id="ordersPerformanceFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#37B446"
                          stopOpacity={0.34}
                        />
                        <stop
                          offset="95%"
                          stopColor="#37B446"
                          stopOpacity={0.07}
                        />
                      </linearGradient>

                      <linearGradient
                        id="revenuePerformanceFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#D6A323"
                          stopOpacity={0.38}
                        />
                        <stop
                          offset="95%"
                          stopColor="#D6A323"
                          stopOpacity={0.08}
                        />
                      </linearGradient>

                      <linearGradient
                        id="aovPerformanceFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#1F1B5F"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="#1F1B5F"
                          stopOpacity={0.06}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid vertical={false} stroke="#EADFCE" />

                    <XAxis
                      dataKey="label"
                      interval={range === "year" ? 0 : "preserveEnd"}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "#777487",
                        fontSize: 10,
                      }}
                    />

                    <YAxis
                      width={64}
                      tickMargin={8}
                      tickFormatter={(value) => chartAxisFormatter.format(asNumber(value))}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "#777487",
                        fontSize: 10,
                      }}
                    />

                    <Tooltip
                      formatter={(value, name) => [
                        name === "Revenue" || name === "Average Order Value"
                          ? formatCurrency(value)
                          : formatNumber(value),
                        name,
                      ]}
                    />

                    <Area
                      type="monotone"
                      dataKey="value"
                      name="Orders"
                      stroke="#37B446"
                      strokeWidth={2}
                      fill="url(#ordersPerformanceFill)"
                    />

                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="#D6A323"
                      strokeWidth={2}
                      fill="url(#revenuePerformanceFill)"
                    />

                    <Area
                      type="monotone"
                      dataKey="averageOrderValue"
                      name="Average Order Value"
                      stroke="#1F1B5F"
                      strokeWidth={2}
                      fill="url(#aovPerformanceFill)"
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={activeChartData}
                    margin={{
                      top: 10,
                      right: 12,
                      left: 8,
                      bottom: 0,
                    }}
                  >
                    <defs>
                      <filter
                        id="dashboardOrdersBarShadow"
                        x="-20%"
                        y="-20%"
                        width="140%"
                        height="140%"
                      >
                        <feDropShadow
                          dx="0"
                          dy="4"
                          stdDeviation="4"
                          floodColor="#37B446"
                          floodOpacity="0.16"
                        />
                      </filter>

                      <filter
                        id="dashboardRevenueBarShadow"
                        x="-20%"
                        y="-20%"
                        width="140%"
                        height="140%"
                      >
                        <feDropShadow
                          dx="0"
                          dy="4"
                          stdDeviation="4"
                          floodColor="#B98514"
                          floodOpacity="0.18"
                        />
                      </filter>
                    </defs>

                    <CartesianGrid vertical={false} stroke="#EADFCE" />

                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "#777487",
                        fontSize: 10,
                      }}
                    />

                    <YAxis
                      width={64}
                      tickMargin={8}
                      tickFormatter={(value) => chartAxisFormatter.format(asNumber(value))}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "#777487",
                        fontSize: 10,
                      }}
                    />

                    <Tooltip
                      formatter={(value, name) => [
                        name === "Revenue"
                          ? formatCurrency(value)
                          : formatNumber(value),
                        name,
                      ]}
                    />

                    <Bar
                      dataKey="orders"
                      name={
                        chartView === "top_products" ? "Units Sold" : "Orders"
                      }
                      fill="#37B446"
                      barSize={38}
                      shape={
                        <RoundedDashboardBar shadowId="dashboardOrdersBarShadow" />
                      }
                    />

                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      fill="#D6A323"
                      barSize={38}
                      shape={
                        <RoundedDashboardBar shadowId="dashboardRevenueBarShadow" />
                      }
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-slate-400">
                <img
                  src="/Img/noData.png"
                  alt="No Data Found"
                  className="h-28 w-28 object-contain"
                />

                <span className="text-sm font-medium">
                  No performance data found
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Order Status */}
        <section className={`${CLASS_ADMIN_CARD} p-5`}>
          <div className="mb-4 border-b border-[var(--admin-line)] pb-3">
            <h2 className={CLASS_SECTION_TITLE}>Order Status</h2>
          </div>

          <div className="grid items-center gap-4 sm:grid-cols-[160px_1fr] xl:grid-cols-1 2xl:grid-cols-[170px_1fr]">
            {isDashboardLoading ? (
              <div className="col-span-full flex h-[250px] items-center justify-center">
                <Loader fullScreen={false} size="h-8 w-8" />
              </div>
            ) : statusTotal === 0 ? (
              <div className="col-span-full flex h-[300px] w-full flex-col items-center justify-center gap-2 text-center text-slate-400">
                <img
                  src="/Img/noData.png"
                  alt="No order status data"
                  className="h-28 w-28 object-contain"
                />

                <span className="text-sm font-medium">
                  No order status data found
                </span>
              </div>
            ) : (
              <>
                <div className="relative h-[170px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusRows}
                        dataKey="value"
                        nameKey="label"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={1}
                      >
                        {statusRows.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[21px] font-bold text-[var(--admin-ink)]">
                      {formatNumber(statusTotal)}
                    </span>

                    <span className="text-[10px] text-[var(--admin-muted)]">
                      Total Orders
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {statusRows.map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between gap-3 text-[11px]"
                    >
                      <span className="inline-flex items-center gap-2 capitalize text-[var(--admin-ink)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: row.color,
                          }}
                        />
                        {row.label}
                      </span>

                      <span className="font-semibold text-[var(--admin-ink)]">
                        {formatNumber(row.value)}
                        {` (${Math.round((row.value / statusTotal) * 100)}%)`}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Tables */}
      {/* Tables */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Top Products */}
        <section className={`${CLASS_ADMIN_CARD} overflow-hidden bg-white`}>
          <div className={CLASS_CARD_HEADER}>
            <h2 className={CLASS_SECTION_TITLE}>Top Products</h2>

            <TransparentButton
              type="button"
              label="See All"
              className={CLASS_TABLE_ACTION}
              onClick={() => navigate("/app/product-catalog")}
            />
          </div>

          <DataTable
            columns={topProductsColumns}
            data={topProducts}
            loading={isDashboardLoading}
            totalCount={topProducts.length}
            page={1}
            pageSize={Math.max(topProducts.length, 1)}
            exportConfig={null}
            rowKey={(product, index) =>
              product?.product_id ||
              product?.productId ||
              product?._id ||
              product?.id ||
              index
            }
            emptyText="No top products available."
            cardClassName="overflow-hidden rounded-none border-0 shadow-none"
            tableContainerClassName="hide-scrollbar overflow-x-auto"
          />
        </section>

        {/* Recent Orders */}
        <section className={`${CLASS_ADMIN_CARD} overflow-hidden bg-white`}>
          <div className={CLASS_CARD_HEADER}>
            <h2 className={CLASS_SECTION_TITLE}>Recent Orders</h2>

            <TransparentButton
              type="button"
              label="See All"
              className={CLASS_TABLE_ACTION}
              onClick={() => navigate("/app/orders")}
            />
          </div>

          <DataTable
            columns={recentOrdersColumns}
            data={recentOrders}
            loading={isDashboardLoading}
            totalCount={recentOrders.length}
            page={1}
            pageSize={Math.max(recentOrders.length, 1)}
            exportConfig={null}
            rowKey={(order, index) =>
              order?._id ||
              order?.id ||
              order?.orderId ||
              order?.order_id ||
              order?.order_no ||
              index
            }
            emptyText="No recent orders available."
            cardClassName="overflow-hidden rounded-none border-0 shadow-none"
            tableContainerClassName="hide-scrollbar overflow-x-auto"
            tableClassName="min-w-[700px]"
          />
        </section>
      </div>
    </div>
  );
}
