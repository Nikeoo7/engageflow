import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { registerRequestSchema } from '@engageflow/contracts';
import { useRegisterMutation } from '../../api/api';
import { Button } from '../../components/Button';
import { FormField } from '../../components/FormField';
import { getErrorMessage } from '../../lib/errors';
import { validateForm } from '../../lib/validation';
import { AuthLayout } from './AuthLayout';
import styles from './AuthForm.module.css';

const MESSAGES = {
  name: 'Enter your name',
  email: 'Enter a valid email address',
  workspaceName: 'Enter a workspace name',
  password: 'Use between 12 and 128 characters',
};

export function RegisterPage() {
  const [register, { isLoading, error }] = useRegisterMutation();
  const [fields, setFields] = useState({ name: '', email: '', workspaceName: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateForm(registerRequestSchema, fields, MESSAGES);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    await register(result.data);
  }

  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="You will be the owner and can invite your team later."
      footer={
        <>
          Already have an account? <Link to="/login">Log in</Link>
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
          label="Your name"
          autoComplete="name"
          value={fields.name}
          onChange={(e) => setFields({ ...fields, name: e.target.value })}
          error={errors['name']}
        />
        <FormField
          label="Work email"
          type="email"
          autoComplete="email"
          value={fields.email}
          onChange={(e) => setFields({ ...fields, email: e.target.value })}
          error={errors['email']}
        />
        <FormField
          label="Workspace name"
          hint="Usually your company or team name."
          value={fields.workspaceName}
          onChange={(e) => setFields({ ...fields, workspaceName: e.target.value })}
          error={errors['workspaceName']}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 12 characters."
          value={fields.password}
          onChange={(e) => setFields({ ...fields, password: e.target.value })}
          error={errors['password']}
        />
        <Button type="submit" block disabled={isLoading}>
          {isLoading ? 'Creating workspace…' : 'Create workspace'}
        </Button>
      </form>
    </AuthLayout>
  );
}
