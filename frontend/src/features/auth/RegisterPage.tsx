import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { ApiError, errorMessage } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { Field } from '../../components/Field';
import { FormError } from '../../components/States';
import { useAuth } from './AuthContext';

interface RegisterForm {
  name: string;
  email: string;
  password: string;
}

export function RegisterPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterForm>();

  // Registering does not log in on the server, so log in straight after with the same details.
  const signUp = useMutation({
    mutationFn: async (values: RegisterForm) => {
      await authApi.register(values);
      return authApi.login({ email: values.email, password: values.password });
    },
    onSuccess: ({ token, user }) => {
      signIn(token, user);
      void navigate('/events', { replace: true });
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        for (const detail of error.details) {
          if (detail.field === 'name' || detail.field === 'email' || detail.field === 'password') {
            setError(detail.field, { message: `This ${detail.message}` });
          }
        }
      }
    },
  });

  return (
    <section className="auth-card" aria-labelledby="register-title">
      <h1 id="register-title" className="page-title">
        Create an account
      </h1>
      <form noValidate className="stack" onSubmit={handleSubmit((values) => signUp.mutate(values))}>
        <Field
          label="Name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name', {
            required: 'Enter your name',
            validate: (v) => v.trim() !== '' || 'Enter your name',
            maxLength: { value: 100, message: 'Use at most 100 characters' },
          })}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'Enter your email',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'Enter a valid email address',
            },
          })}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password', {
            required: 'Choose a password',
            minLength: { value: 8, message: 'Use at least 8 characters' },
          })}
        />
        <FormError
          message={
            signUp.isError && !(signUp.error instanceof ApiError && signUp.error.details.length > 0)
              ? errorMessage(signUp.error)
              : null
          }
        />
        <button type="submit" className="btn btn-primary btn-block" disabled={signUp.isPending}>
          {signUp.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </section>
  );
}
