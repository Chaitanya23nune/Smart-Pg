import { useEffect, useState } from 'react';
import { Container, Card, Table, Button, Alert } from 'react-bootstrap';
import { useSearchParams, Link } from 'react-router-dom';
import AppNavbar from '../components/AppNavbar';
import api from '../api';

export default function ResidentPayments() {
  const [bills, setBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [params] = useSearchParams();

  const load = async () => {
    try {
      const [b, p] = await Promise.all([api.get('/resident/bills'), api.get('/resident/payments')]);
      setBills(b.data);
      setPayments(p.data);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load');
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const success = params.get('success');
    const sessionId = params.get('session_id');
    if (success === '1' && sessionId) {
      (async () => {
        try {
          await api.post('/resident/pay/stripe/confirm', { sessionId });
          setMsg('Payment recorded. Thank you!');
          load();
        } catch (e) {
          setErr(e.response?.data?.message || 'Could not confirm payment');
        }
      })();
    }
    if (params.get('canceled') === '1') setErr('Payment canceled.');
  }, [params]);

  const paidBillIds = new Set(
    payments.filter((p) => p.status === 'paid').map((p) => p.billId?.toString?.() || p.billId)
  );

  const payDemo = async (billId) => {
    setErr('');
    try {
      await api.post('/resident/pay/demo', { billId });
      setMsg('Demo payment completed.');
      load();
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed');
    }
  };

  const payStripe = async (billId) => {
    setErr('');
    try {
      const { data } = await api.post('/resident/pay/stripe/checkout', { billId });
      if (data.alreadyPaid) {
        setMsg('Already paid.');
        return;
      }
      if (data.url) window.location.href = data.url;
    } catch (e) {
      setErr(e.response?.data?.message || 'Stripe unavailable — use demo pay or configure keys.');
    }
  };

  return (
    <>
      <AppNavbar title="Payments" />
      <Container className="pb-5" style={{ maxWidth: 900 }}>
        <div className="mb-3">
          <Link to="/resident" className="small">
            ← Back to dashboard
          </Link>
        </div>
        {msg && (
          <Alert variant="success" dismissible onClose={() => setMsg('')}>
            {msg}
          </Alert>
        )}
        {err && (
          <Alert variant="danger" dismissible onClose={() => setErr('')}>
            {err}
          </Alert>
        )}

        <Card className="eb-card text-light mb-4">
          <Card.Body>
            <h5 className="mb-3">Pay your share</h5>
            <Table striped bordered hover variant="eb-table" size="sm" responsive>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => {
                  const id = b._id.toString?.() || b._id;
                  const paid = paidBillIds.has(id);
                  return (
                    <tr key={id}>
                      <td>
                        {b.periodStart} → {b.periodEnd}
                      </td>
                      <td>₹{b.myShare?.toFixed?.(2) ?? b.myShare}</td>
                      <td>{paid ? 'Paid' : 'Due'}</td>
                      <td className="d-flex flex-wrap gap-1">
                        {!paid && (
                          <>
                            <Button size="sm" className="btn-eb-primary" onClick={() => payDemo(b._id)}>
                              Pay (demo)
                            </Button>
                            <Button size="sm" variant="btn-light" onClick={() => payStripe(b._id)}>
                              Pay with card (Stripe)
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <p className="small text-muted-custom mb-0">
              Demo payment records a completed payment without charging a card. Add{' '}
              <code className="text-light">STRIPE_SECRET_KEY</code> on the server for real Checkout.
            </p>
          </Card.Body>
        </Card>

        <Card className="eb-card text-light">
          <Card.Body>
            <h5 className="mb-3">Payment history</h5>
            <Table striped bordered hover variant="eb-table" size="sm" responsive>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bill</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-muted-custom">
                      No payments yet.
                    </td>
                  </tr>
                )}
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td>{new Date(p.createdAt).toLocaleString()}</td>
                    <td className="text-truncate" style={{ maxWidth: 120 }}>
                      {p.billId}
                    </td>
                    <td>₹{p.amount}</td>
                    <td>{p.method}</td>
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      </Container>
    </>
  );
}
