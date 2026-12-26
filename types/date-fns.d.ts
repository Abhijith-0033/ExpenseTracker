declare module 'date-fns' {
  export type DateArg<DateType extends Date> = DateType | number | string;
  export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;
  export type Month = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
  export type Quarter = 1 | 2 | 3 | 4;
  export type FirstWeekContainsDate = 1 | 4;
  export type RoundingMethod = 'ceil' | 'floor' | 'round' | 'trunc';
  export type ContextFn<DateType extends Date> = (
    value: DateArg<Date> & {},
  ) => DateType;

  export interface Interval<
    StartType extends DateArg<Date> = DateArg<Date>,
    EndType extends DateArg<Date> = DateArg<Date>,
  > {
    start: StartType;
    end: EndType;
  }

  export interface Duration {
    years?: number;
    months?: number;
    weeks?: number;
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
  }

  export interface ContextOptions<DateType extends Date> {
    in?: ContextFn<DateType> | undefined;
  }

  export interface StepOptions {
    step?: number;
  }

  export interface WeekOptions {
    weekStartsOn?: Day;
  }

  export interface FirstWeekContainsDateOptions {
    firstWeekContainsDate?: FirstWeekContainsDate;
  }

  export interface RoundingOptions {
    roundingMethod?: RoundingMethod;
  }

  export interface AdditionalTokensOptions {
    useAdditionalWeekYearTokens?: boolean;
    useAdditionalDayOfYearTokens?: boolean;
  }

  export interface LocalizedOptions {
    locale?: Record<string, unknown>;
  }

  export interface FormatOptions
    extends LocalizedOptions,
      WeekOptions,
      FirstWeekContainsDateOptions,
      AdditionalTokensOptions,
      ContextOptions<Date> {}

  export type FormatDateOptions = FormatOptions;

  export interface FormatDistanceOptions
    extends LocalizedOptions,
      ContextOptions<Date> {
    includeSeconds?: boolean;
    addSuffix?: boolean;
  }

  export interface FormatDistanceToNowOptions
    extends FormatDistanceOptions,
      ContextOptions<Date> {}

  export interface ParseISOOptions<DateType extends Date = Date>
    extends ContextOptions<DateType> {
    additionalDigits?: 0 | 1 | 2;
  }

  export interface EachDayOfIntervalOptions<DateType extends Date = Date>
    extends StepOptions,
      ContextOptions<DateType> {}

  export type EachDayOfIntervalResult<
    IntervalType extends Interval,
    Options extends EachDayOfIntervalOptions | undefined,
  > = Array<
    Options extends EachDayOfIntervalOptions<infer DateType>
      ? DateType
      : IntervalType['start'] extends Date
        ? IntervalType['start']
        : IntervalType['end'] extends Date
          ? IntervalType['end']
          : Date
  >;

  export interface StartOfWeekOptions<DateType extends Date = Date>
    extends LocalizedOptions,
      WeekOptions,
      ContextOptions<DateType> {}

  export interface EndOfWeekOptions<DateType extends Date = Date>
    extends LocalizedOptions,
      WeekOptions,
      ContextOptions<DateType> {}

  export interface DifferenceInWeeksOptions
    extends RoundingOptions,
      ContextOptions<Date> {}

  export interface DifferenceInMonthsOptions extends ContextOptions<Date> {}
  export interface DifferenceInYearsOptions extends ContextOptions<Date> {}
  export interface DifferenceInHoursOptions
    extends RoundingOptions,
      ContextOptions<Date> {}
  export interface DifferenceInMinutesOptions
    extends RoundingOptions,
      ContextOptions<Date> {}
  export interface DifferenceInSecondsOptions
    extends RoundingOptions,
      ContextOptions<Date> {}

  export function add<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    duration: Duration,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addDays<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addHours<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addMinutes<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addMonths<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addSeconds<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addWeeks<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function addYears<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function compareAsc(
    dateLeft: DateArg<Date> & {},
    dateRight: DateArg<Date> & {},
  ): number;

  export function compareDesc(
    dateLeft: DateArg<Date> & {},
    dateRight: DateArg<Date> & {},
  ): number;

  export function differenceInCalendarDays(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function differenceInCalendarMonths(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function differenceInDays(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function differenceInHours(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInHoursOptions,
  ): number;

  export function differenceInMinutes(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInMinutesOptions,
  ): number;

  export function differenceInMonths(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInMonthsOptions,
  ): number;

  export function differenceInSeconds(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInSecondsOptions,
  ): number;

  export function differenceInWeeks(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInWeeksOptions,
  ): number;

  export function differenceInYears(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: DifferenceInYearsOptions,
  ): number;

  export function eachDayOfInterval<
    IntervalType extends Interval,
    Options extends EachDayOfIntervalOptions | undefined = undefined,
  >(
    interval: IntervalType,
    options?: Options,
  ): EachDayOfIntervalResult<IntervalType, Options>;

  export function endOfDay<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function endOfMonth<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function endOfWeek<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: EndOfWeekOptions<ResultDate>,
  ): ResultDate;

  export function endOfYear<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function format(
    date: DateArg<Date> & {},
    formatStr: string,
    options?: FormatOptions,
  ): string;

  export const formatDate: typeof format;

  export function formatDistance(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: FormatDistanceOptions,
  ): string;

  export function formatDistanceToNow(
    date: DateArg<Date> & {},
    options?: FormatDistanceToNowOptions,
  ): string;

  export function formatISO(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date> & {
      format?: 'extended' | 'basic';
      representation?: 'complete' | 'date' | 'time';
    },
  ): string;

  export function getDate(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getDay(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getDaysInMonth(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getHours(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getMinutes(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getMonth(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function getYear(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): number;

  export function isAfter(
    date: DateArg<Date> & {},
    dateToCompare: DateArg<Date> & {},
  ): boolean;

  export function isBefore(
    date: DateArg<Date> & {},
    dateToCompare: DateArg<Date> & {},
  ): boolean;

  export function isEqual(
    dateLeft: DateArg<Date> & {},
    dateRight: DateArg<Date> & {},
  ): boolean;

  export function isFuture(date: DateArg<Date> & {}): boolean;

  export function isPast(date: DateArg<Date> & {}): boolean;

  export function isSameDay(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isSameMonth(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isSameWeek(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: StartOfWeekOptions<Date>,
  ): boolean;

  export function isSameYear(
    laterDate: DateArg<Date> & {},
    earlierDate: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isToday(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isTomorrow(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isValid(date: unknown): boolean;

  export function isWeekend(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function isWithinInterval(
    date: DateArg<Date> & {},
    interval: Interval,
    options?: ContextOptions<Date>,
  ): boolean;

  export function isYesterday(
    date: DateArg<Date> & {},
    options?: ContextOptions<Date>,
  ): boolean;

  export function lastDayOfMonth<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function max<DateType extends Date>(
    dates: Array<DateArg<DateType>>,
  ): DateType;

  export function min<DateType extends Date>(
    dates: Array<DateArg<DateType>>,
  ): DateType;

  export function parse<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    dateStr: string,
    formatStr: string,
    referenceDate: DateArg<DateType>,
    options?: FormatOptions & ContextOptions<ResultDate>,
  ): ResultDate;

  export function parseISO<
    DateType extends Date = Date,
    ResultDate extends Date = DateType,
  >(
    argument: string,
    options?: ParseISOOptions<ResultDate>,
  ): ResultDate;

  export function setDate<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    dayOfMonth: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function setHours<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    hours: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function setMinutes<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    minutes: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function setMonth<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    month: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function setYear<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    year: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function startOfDay<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function startOfMonth<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function startOfToday(): Date;

  export function startOfWeek<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: StartOfWeekOptions<ResultDate>,
  ): ResultDate;

  export function startOfYear<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function sub<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    duration: Duration,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subDays<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subHours<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subMinutes<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subMonths<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subSeconds<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subWeeks<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function subYears<
    DateType extends Date,
    ResultDate extends Date = DateType,
  >(
    date: DateArg<DateType>,
    amount: number,
    options?: ContextOptions<ResultDate>,
  ): ResultDate;

  export function toDate<DateType extends Date = Date>(
    argument: DateArg<DateType>,
    options?: ContextOptions<DateType>,
  ): DateType;
}
