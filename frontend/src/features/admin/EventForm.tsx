import { useForm } from 'react-hook-form';
import { ApiError } from '../../api/client';
import { CATEGORIES, type Category, type Event, type EventInput } from '../../api/types';
import { Field } from '../../components/Field';
import { FormError } from '../../components/States';
import { fromLocalInput, toLocalInput } from '../../lib/time';

interface FormValues {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: string;
  seatsAvailable: string;
}

interface EventFormProps {
  /** Editing when given; seats are then left out, as PUT cannot change them. */
  event?: Event;
  pending: boolean;
  error: unknown;
  submitLabel: string;
  onSubmit: (values: EventInput) => void;
  onCancel: () => void;
}

/** Checked when the form is submitted, so it reads the clock then. */
const isFuture = (value: string) =>
  new Date(value).getTime() > Date.now() || 'Choose a time in the future';

const fieldMessage = (error: unknown, field: string) =>
  error instanceof ApiError ? error.details.find((d) => d.field === field)?.message : undefined;

export function EventForm({
  event,
  pending,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: EventFormProps) {
  const editing = event !== undefined;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: event
      ? {
          code: event.code,
          name: event.name,
          venue: event.venue,
          category: event.category,
          startsAt: toLocalInput(event.startsAt),
          ticketPrice: event.ticketPrice,
          seatsAvailable: String(event.seatsAvailable),
        }
      : { category: 'CONCERT', seatsAvailable: '100' },
  });

  const serverError = (field: keyof FormValues) => {
    const message = fieldMessage(error, field);
    return message ? `This ${message}` : undefined;
  };

  return (
    <form
      noValidate
      className="form-grid"
      onSubmit={handleSubmit((v) =>
        onSubmit({
          code: v.code,
          name: v.name,
          venue: v.venue,
          category: v.category,
          startsAt: fromLocalInput(v.startsAt),
          ticketPrice: Number(v.ticketPrice),
          seatsAvailable: Number(v.seatsAvailable),
        }),
      )}
    >
      <Field
        label="Code"
        hint="3–20 letters, digits, - or _"
        error={errors.code?.message ?? serverError('code')}
        {...register('code', {
          required: 'Enter a code',
          pattern: {
            value: /^\s*[A-Za-z0-9_-]{3,20}\s*$/,
            message: 'Use 3–20 letters, digits, - or _',
          },
        })}
      />
      <Field
        label="Name"
        error={errors.name?.message ?? serverError('name')}
        {...register('name', {
          required: 'Enter a name',
          maxLength: { value: 200, message: 'Too long' },
        })}
      />
      <Field
        label="Venue"
        error={errors.venue?.message ?? serverError('venue')}
        {...register('venue', {
          required: 'Enter a venue',
          maxLength: { value: 200, message: 'Too long' },
        })}
      />
      <div className="field">
        <label htmlFor="category" className="field-label">
          Category
        </label>
        <select id="category" className="input" {...register('category')}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0) + c.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="Starts at"
        type="datetime-local"
        hint="Your local time"
        error={errors.startsAt?.message ?? serverError('startsAt')}
        {...register('startsAt', {
          required: 'Choose a start time',
          validate: isFuture,
        })}
      />
      <Field
        label="Ticket price (₹)"
        inputMode="decimal"
        error={errors.ticketPrice?.message ?? serverError('ticketPrice')}
        {...register('ticketPrice', {
          required: 'Enter a price',
          pattern: { value: /^\d{1,8}(\.\d{1,2})?$/, message: 'Use a price like 499 or 499.50' },
        })}
      />
      {!editing && (
        <Field
          label="Seats"
          inputMode="numeric"
          error={errors.seatsAvailable?.message ?? serverError('seatsAvailable')}
          {...register('seatsAvailable', {
            required: 'Enter the number of seats',
            pattern: { value: /^\d+$/, message: 'Use a whole number' },
            validate: (v) => Number(v) <= 1_000_000 || 'At most 1,000,000',
          })}
        />
      )}
      <div className="form-grid-full">
        <FormError
          message={
            error instanceof ApiError && error.details.length === 0
              ? error.message
              : error && !(error instanceof ApiError)
                ? 'Something went wrong. Please try again.'
                : null
          }
        />
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? 'Saving…' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
