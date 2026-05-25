import { useEffect, useState } from 'react';
import { Container, Card, Form, Button, Alert } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AppNavbar from '../components/AppNavbar';
import { useAuth } from '../context/AuthContext';

const titles = {
  admin: 'Admin login',
  manager: 'Manager login',
  resident: 'Resident login',
};

export default function Login() {
  const { role } = useParams();
  const { login, user, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const title = titles[role] || 'Login';

  useEffect(() => {
    if (!user || !role) return;
    if (user.role !== role) return;
    const dest = role === 'admin' ? '/admin' : role === 'manager' ? '/manager' : '/resident';
    navigate(dest, { replace: true });
  }, [user, role, navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const u = await login(email, password);
      if (u.role !== role) {
        logout();
        setErr(`This account is registered as ${u.role}, not ${role}.`);
        return;
      }
      const dest = role === 'admin' ? '/admin' : role === 'manager' ? '/manager' : '/resident';
      navigate(dest, { replace: true });
    } catch {
      setErr('Invalid email or password.');
    }
  };

  return (
    <>
      <AppNavbar title={title} />
      <Container className="py-4" style={{ maxWidth: 440 }}>
        <Card className="eb-card text-light">
          <Card.Body>
            <h2 className="h4 mb-3">{title}</h2>
            {err && <Alert variant="danger">{err}</Alert>}
            <Form onSubmit={submit}>
              <Form.Group className="mb-3">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="username"
                />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Password</Form.Label>
                <Form.Control
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </Form.Group>
              <Button type="submit" className="btn-eb-primary w-100">
                Sign in
              </Button>
            </Form>
            <div className="text-center mt-3">
              <Link to="/" className="small">
                ← Choose another role
              </Link>
            </div>
          </Card.Body>
        </Card>
      </Container>
    </>
  );
}
