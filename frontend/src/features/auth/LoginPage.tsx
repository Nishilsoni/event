import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { errorMessage } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { Field } from '../../components/Field';
import { FormError } from '../../components/States';
import { useAuth } from './AuthContext';

interface LoginForm {
  email: string;
  password: string;
}

export function LoginPage() {
  const { signIn, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>();

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ token, user }) => {
      signIn(token, user);
      void navigate(from ? `${from.pathname}${from.search}` : '/events', { replace: true });
    },
  });

  return (
    <section className="auth-card" aria-labelledby="login-title">
      <h1 id="login-title" className="page-title">
        Log in
      </h1>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <form noValidate className="stack" onSubmit={handleSubmit((values) => login.mutate(values))}>
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', { required: 'Enter your email' })}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', { required: 'Enter your password' })}
        />
        <FormError message={login.isError ? errorMessage(login.error) : null} />
        <button type="submit" className="btn btn-primary btn-block" disabled={login.isPending}>
          {login.isPending ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="muted">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </section>
  );
}
