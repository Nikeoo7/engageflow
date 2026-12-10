import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { loginRequestSchema } from '@engageflow/contracts';
import { useLoginMutation } from '../../api/api';
import { Button } from '../../components/Button';
import { FormField } from '../../components/FormField';
import { getErrorMessage } from '../../lib/errors';
import { validateForm } from '../../lib/validation';
import { AuthLayout } from './AuthLayout';
import styles from './AuthForm.module.css';

const MESSAGES = {
  email: 'Enter a valid email address',
  password: 'Enter your password',
};

export function LoginPage() {
  const [login, { isLoading, error }] = useLoginMutation();
  const [fields, setFields] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateForm(loginRequestSchema, fields, MESSAGES);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    // On success the store flips to "authenticated" and the router redirects to the dashboard.
    await login(result.data);
  }

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back. Pick up where you left off."
      footer={
        <>
          New to EngageFlow? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={(e) => void handleSubmit(e)} noValidate>
        {error ? (
          <p role="alert" className={styles.alert}>
            {getErrorMessage(error)}
          </p>
        ) : null}
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          value={fields.email}
          onChange={(e) => setFields({ ...fields, email: e.target.value })}
          error={errors['email']}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={fields.password}
          onChange={(e) => setFields({ ...fields, password: e.target.value })}
          error={errors['password']}
        />
        <Button type="submit" block disabled={isLoading}>
          {isLoading ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
