# What exists

Written by `node scripts/index-components.mjs`; do not edit. Reuse before writing.
Props: `node scripts/index-components.mjs DataTable` prints them from the code.

## Components

- `@/app/layouts/AppLayout` AppLayout
- `@/app/layouts/AppShell` AppShell
- `@/app/layouts/AuthLayout` AuthLayout
- `@/app/providers/AppProviders` AppProviders
- `@/components/form` FormSubmitError, Form, FormActions, FormField, FormSection, RepeatableFields
- `@/components/layout/navbar` Navbar, MobileMenuButton, NavbarSearch, UserMenu, NotificationMenu
- `@/components/layout/page` PageContainer, Breadcrumb, PageHeader, PageToolbar
- `@/components/layout/sidebar` Sidebar, MobileSidebar, SidebarNav, SidebarProvider
- `@/components/shared/charts` LineChart, BarChart, ChartTooltip, ChartFrame, DonutChart, RankChart, Sparkline
- `@/components/shared/command-menu` CommandMenu
- `@/components/shared/confirm` ConfirmProvider
- `@/components/shared/data-table` DataTable, FilterBar, RowActions
- `@/components/shared/error-boundary` ErrorBoundary
- `@/components/shared/infinite-list` InfiniteList
- `@/components/shared/lazy-section` LazySection
- `@/components/shared/states` EmptyState, NoResults, ErrorState, AsyncView, OfflineBanner
- `@/components/shared/theme` ThemeMenu, ThemeField
- `@/components/shared/unsaved-changes` UnsavedChangesGuard
- `@/components/shared/virtual-list` VirtualList
- `@/components/ui/accordion` Accordion
- `@/components/ui/alert` Alert
- `@/components/ui/avatar` Avatar
- `@/components/ui/badge` Badge
- `@/components/ui/button` Button, IconButton
- `@/components/ui/card` Card, StatCard
- `@/components/ui/copy-button` CopyButton
- `@/components/ui/dropdown-menu` DropdownMenu
- `@/components/ui/fields` FieldShell, CheckboxBox, Checkbox, CheckboxGroup, RadioGroup, Switch, DateControl, DatePicker, DateRangePicker, DateTimePicker, MonthPicker, YearPicker, TimePicker, AddressFields, CitySelect, CountrySelect, CountryMultiSelect, PhoneInput, StateSelect, CurrencyInput, NumberInput, PercentInput, Rating, Slider, RangeSlider, ColorPicker, Dropdown, Combobox, MultiDropdown, TransferList, TreeSelect, TimezoneSelect, CurrencySelect, LanguageSelect, InlineEdit, Input, MaskedInput, OtpInput, PasswordInput, SearchInput, Chip, TagsInput, Textarea, FileUpload, ImageUpload, AvatarUpload, SignaturePad
- `@/components/ui/image` Image
- `@/components/ui/key-value-list` KeyValueList
- `@/components/ui/loader` PageLoader, SectionLoader, LoadingOverlay, TopProgressBar, Progress, Spinner
- `@/components/ui/modal` Dialog, Modal, Drawer
- `@/components/ui/pagination` Pagination
- `@/components/ui/skeleton` Skeleton, TextSkeleton, CardSkeleton, FormSkeleton, TableSkeleton, PageSkeleton
- `@/components/ui/stepper` Stepper
- `@/components/ui/tabs` Tabs
- `@/components/ui/timeline` Timeline
- `@/components/ui/toast` Toaster
- `@/components/ui/tooltip` Tooltip

## Hooks

- `@/hooks` useSidebar, useWidth, useReading, useConfirm, useTableState, useUnsavedChanges, useField, usePopup, useTimeOptions, useClipboard, useControllableState, useDebouncedCallback, useDelayedLoading, useDisclosure, useKeyboardShortcut, useLocalStorage, useMergedRefs, useOnlineStatus, useRealtimeConnection, useRealtimeStatus, useRealtimeMessage, useRealtimeInvalidate, useStableCallback, useStepper, useTheme, useApplyTheme, useUrlState

## Utils and lib

- `@/lib/cn` cn
- `@/lib/idle` whenIdle
- `@/lib/lazy` retryImport, isChunkError
- `@/lib/locations` countryName, getCountryOptions, getStateOptions
- `@/lib/phone` isValidPhone
- `@/lib/preload-routes` isPreloading, preloadPath, preloadOnIntent
- `@/lib/query-client` shouldRetry, queryClient
- `@/lib/realtime` createRealtime
- `@/lib/stale-deploy` recoverFromStaleDeploy
- `@/lib/web-vitals` reportWebVitals, sendVitalTo
- `@/utils/csv` toCsv, downloadText
- `@/utils/date` toIso, parts, isValidIso, todayIso, daysInMonth, addDays, addMonths, weekday, startOfMonth, formatIso, formatTyped, typedPlaceholder, parseTyped
- `@/utils/dom` setNativeValue
- `@/utils/format-file-size` formatFileSize

## Features

- `@/features/auth`
