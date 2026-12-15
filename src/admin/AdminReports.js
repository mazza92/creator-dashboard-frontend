import React, { useState, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { Form, Input, message } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import api from '../config/api';
import { adminHeaders, adminLogin, adminLogout, hasAdminToken } from './adminAuth';

// Admin credentials
const ADMIN_EMAIL = 'team@newcollab.co';

// Color palette
const colors = {
  rose: '#E11D48',
  black: '#0F0F0F',
  violet: '#7C3AED',
  green: '#059669',
  amber: '#D97706',
  bg: '#F5F5F7',
  surface: '#FFFFFF',
  border: '#E8E8E8',
  text: '#0F0F0F',
  text2: '#555',
  text3: '#999'
};

// Traffic source colors
const SOURCE_COLORS = {
  Organic:  colors.green,
  Direct:   colors.black,
  Social:   colors.rose,
  Referral: colors.violet,
  Email:    '#2563EB',
  Paid:     colors.amber,
  Other:    colors.text3,
};

// Period options for date range selector
const PERIOD_OPTIONS = [
  { key: '7d', label: 'Last 7 days' },
  { key: '14d', label: 'Last 14 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: '180d', label: 'Last 180 days' },
  { key: 'all', label: 'All time' },
];

const POLLY_MOMENT_LABELS = {
  pitch: 'Tried to write a pitch with no credits left',
  retry: 'Asked again after the paywall',
  after_send: 'Just sent a pitch, credits used up',
  kit_view: 'A brand viewed their kit',
  chip: 'Tapped a Pro button',
  starter: 'Pro button on the first screen',
  credits_out: 'Monthly credits used up',
  offer: 'Pro offer in the chat',
  paid_reply: 'Turning a yes into a paid deal',
  no_polly_paywall: 'No Polly prompt',
  unknown: 'Unknown',
};

const CHECKOUT_LABELS = {
  polly: 'From Polly',
  directory: 'From the directory',
  timeline: 'From the timeline',
  my_kit: 'From My Kit',
  winback: 'Win-back',
  other: 'Another screen',
  unknown: 'Unknown screen',
};

function pollyPct(part, whole) {
  const n = Number(part) || 0;
  const d = Number(whole) || 0;
  if (!d) return '0%';
  return `${Math.round((n / d) * 100)}%`;
}

function formatPollyUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(4)}`;
}

function formatPollyTokens(value) {
  const n = Number(value) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 100) / 10}k`;
  return String(n);
}

function momentLines(moments, labels) {
  return Object.entries(moments || {})
    .filter(([, n]) => n)
    .sort((a, b) => b[1] - a[1])
    .map(([key, n]) => ({ key, n, label: labels[key] || key.replace(/_/g, ' ') }));
}

const GEMINI_SOURCE_LABELS = {
  polly: 'Polly chat',
  pitches: 'Pitch writing',
  for_you: 'For You ranking',
  gigs: 'Paid brief cleanup',
  pr_ready: 'PR package',
  profile: 'Profile reading',
  signup_photos: 'Signup photo check',
  brand_pages: 'Brand page research',
  brand_depth: 'Brand depth',
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monthly churn rate as bars (one series), the target as a dashed line, hover for the counts. */
function ChurnTrend({ months, target }) {
  const rates = months.map((m) => m.rate || 0);
  const top = Math.max(target * 1.5, ...rates, 10);
  const lastFull = [...months].reverse().find((m) => !m.partial && m.rate != null);
  return (
    <ChurnChart role="img" aria-label={`Monthly churn: ${months.map((m) => `${m.month} ${m.rate ?? 0}%`).join(', ')}`}>
      <ChurnPlot>
        <ChurnTarget style={{ bottom: `${(target / top) * 100}%` }}><span>Target {target}%</span></ChurnTarget>
        {months.map((m) => {
          const [y, mo] = m.month.split('-');
          const label = `${MONTH_NAMES[Number(mo) - 1]}${mo === '01' ? ` ${y}` : ''}`;
          return (
            <ChurnCol key={m.month} tabIndex={0}>
              {m === lastFull ? <ChurnValue>{m.rate}%</ChurnValue> : null}
              <ChurnBar $partial={m.partial} style={{ height: `${Math.max(((m.rate || 0) / top) * 100, m.churned ? 2 : 0)}%` }} />
              <ChurnTip>
                <b>{label}{m.partial ? ' so far' : ''}: {m.rate ?? 0}%</b>
                <span>{m.churned} cancelled of {m.start + m.new} paying</span>
                <span>{m.start} at start · {m.new} new</span>
                {m.churned ? <span>{m.first_month} in their first month</span> : null}
              </ChurnTip>
              <ChurnMonth>{label}{m.partial ? '*' : ''}</ChurnMonth>
            </ChurnCol>
          );
        })}
      </ChurnPlot>
      <ChurnFoot>
        Cancels ÷ paying customers that month (at the start + new). Trial-only cancels excluded.
        {months.some((m) => m.partial) ? ' * Month in progress.' : ''}
      </ChurnFoot>
    </ChurnChart>
  );
}

function PollyConversion({ funnel, cost, calls }) {
  const opened = funnel.steps?.find((s) => s.key === 'opened')?.creators || 0;
  const sawMatches = funnel.steps?.find((s) => s.key === 'matches_shown')?.creators || 0;
  const pitched = funnel.steps?.find((s) => s.key === 'pitch_or_apply')?.creators || 0;
  const prompted = funnel.paywall_any || 0;
  const fromMoments = momentLines(funnel.upgrade_moments, POLLY_MOMENT_LABELS)
    .filter((row) => row.key !== 'no_polly_paywall')
    .reduce((sum, row) => sum + row.n, 0);
  const fromPrompt = funnel.upgraded_from_prompt ?? fromMoments;
  const anyUpgrade = funnel.upgraded_any || 0;
  const prompts = momentLines(funnel.paywall_moments, POLLY_MOMENT_LABELS);
  const checkouts = momentLines(funnel.checkout_sources, CHECKOUT_LABELS);
  const checkoutTotal = checkouts.reduce((sum, row) => sum + row.n, 0);
  const geminiUsd = Number(cost?.gemini_usd ?? cost?.usd) || 0;
  const priced = cost?.priced_turns || 0;

  return (
    <>
      <SectionLabel>Polly to Pro</SectionLabel>
      <TrafficGrid>
        <HealthCard>
          <HcLabel>Opened Polly</HcLabel>
          <HcValue>{opened}</HcValue>
          <HcRate>{funnel.already_pro || 0} already Pro</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Saw brand matches</HcLabel>
          <HcValue>{sawMatches}</HcValue>
          <HcRate>{pollyPct(sawMatches, opened)}</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Pitched or applied</HcLabel>
          <HcValue>{pitched}</HcValue>
          <HcRate>{pollyPct(pitched, opened)}</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Saw a Pro prompt</HcLabel>
          <HcValue>{prompted}</HcValue>
          <HcRate>{pollyPct(prompted, opened)}</HcRate>
        </HealthCard>
      </TrafficGrid>
      <TrafficGrid>
        <HealthCard>
          <HcLabel>Became Pro after a prompt</HcLabel>
          <HcValue $color={fromPrompt > 0 ? 'green' : undefined}>{fromPrompt}</HcValue>
          <HcRate>{pollyPct(fromPrompt, prompted)} of prompted</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Became Pro</HcLabel>
          <HcValue $color={anyUpgrade > 0 ? 'green' : undefined}>{anyUpgrade}</HcValue>
          <HcRate>{pollyPct(anyUpgrade, opened)}</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Paid checkouts</HcLabel>
          <HcValue>{checkoutTotal}</HcValue>
          <HcRate>{checkoutTotal ? checkouts.map((row) => `${row.label} ${row.n}`).join(' · ') : '—'}</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Kit viewed by a brand</HcLabel>
          <HcValue>{funnel.kit_viewed || 0}</HcValue>
        </HealthCard>
      </TrafficGrid>
      {prompts.length ? (
        <TodayCard style={{ marginBottom: 12 }}>
          <TodayHeader>
            <TodayTitle>Pro prompts</TodayTitle>
          </TodayHeader>
          <BrandTable>
            <BrandTableHead>
              <tr>
                <th>Prompt</th>
                <th>Creators</th>
              </tr>
            </BrandTableHead>
            <tbody>
              {prompts.map((row) => (
                <BrandTableRow key={row.key}>
                  <td>{row.label}</td>
                  <td>{row.n}</td>
                </BrandTableRow>
              ))}
            </tbody>
          </BrandTable>
        </TodayCard>
      ) : null}
      <SectionLabel>Gemini API spend</SectionLabel>
      <TrafficGrid>
        <HealthCard>
          <HcLabel>Polly chat</HcLabel>
          <HcValue>{formatPollyUsd(geminiUsd)}</HcValue>
          <HcRate>{priced} replies</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>All Gemini calls</HcLabel>
          <HcValue>{formatPollyUsd(calls?.usd)}</HcValue>
          <HcRate>{calls?.calls || 0} calls</HcRate>
        </HealthCard>
        <HealthCard>
          <HcLabel>Input tokens</HcLabel>
          <HcValue style={{ fontSize: 22, letterSpacing: 0 }}>{formatPollyTokens(cost?.input_tokens)}</HcValue>
        </HealthCard>
        <HealthCard>
          <HcLabel>Output tokens</HcLabel>
          <HcValue style={{ fontSize: 22, letterSpacing: 0 }}>{formatPollyTokens(cost?.output_tokens)}</HcValue>
        </HealthCard>
      </TrafficGrid>
      {(calls?.sources || []).length ? (
        <TodayCard style={{ marginBottom: 12 }}>
          <TodayHeader>
            <TodayTitle>Spend by feature</TodayTitle>
          </TodayHeader>
          <BrandTable>
            <BrandTableHead>
              <tr>
                <th>Feature</th>
                <th>Calls</th>
                <th>Spend</th>
              </tr>
            </BrandTableHead>
            <tbody>
              {calls.sources.map((row) => (
                <BrandTableRow key={row.source}>
                  <td>{GEMINI_SOURCE_LABELS[row.source] || row.source}</td>
                  <td>{row.calls}</td>
                  <td>{formatPollyUsd(row.usd)}</td>
                </BrandTableRow>
              ))}
            </tbody>
          </BrandTable>
        </TodayCard>
      ) : null}
    </>
  );
}

const AdminReports = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [polly, setPolly] = useState(null);
  const [churn, setChurn] = useState(null);
  const [nudgeSent, setNudgeSent] = useState({});
  const [trafficRefreshing, setTrafficRefreshing] = useState(false);
  const [lastFetched, setLastFetched] = useState(null);
  const [atLimitPage, setAtLimitPage] = useState(1);
  const [selectedPeriod, setSelectedPeriod] = useState('7d');
  const [showBrandsTable, setShowBrandsTable] = useState(true);
  const [showCategoryTable, setShowCategoryTable] = useState(false);
  const AT_LIMIT_PER_PAGE = 10;

  // Check auth on mount
  useEffect(() => {
    const authStatus = sessionStorage.getItem('adminReportsAuth');
    if (authStatus === 'true' && hasAdminToken()) {
      setIsAuthenticated(true);
    }
  }, []);

  // Load data when authenticated or period changes
  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboardData();
    }
  }, [isAuthenticated, selectedPeriod]);

  const getApiConfig = () => ({
    headers: adminHeaders()
  });

  const fetchDashboardData = async (bustCache = false) => {
    setLoading(true);
    try {
      // Request all at-limit users (up to 200) for proper pagination
      const params = new URLSearchParams();
      if (bustCache) params.append('bust', '1');
      params.append('at_limit_limit', '200');
      params.append('period', selectedPeriod);
      const url = `/api/admin/reports/founder-dashboard?${params.toString()}`;
      const pollyUrl = `/api/admin/reports/polly?period=${selectedPeriod}`;
      const [{ data: dashboardData }, pollyRes, churnRes] = await Promise.all([
        api.get(url, getApiConfig()),
        api.get(pollyUrl, getApiConfig()).catch(() => ({ data: null })),
        api.get('/api/subscription/admin/retention-report?days=90', getApiConfig()).catch(() => ({ data: null })),
      ]);
      setData(dashboardData);
      setPolly(pollyRes?.data || null);
      setChurn(churnRes?.data?.success ? churnRes.data : null);
      setLastFetched(new Date());
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
      message.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  const refreshTraffic = async () => {
    if (trafficRefreshing) return;
    setTrafficRefreshing(true);
    try {
      const { data: dashboardData } = await api.get(
        '/api/admin/reports/founder-dashboard?bust=1',
        getApiConfig()
      );
      setData(dashboardData);
      setLastFetched(new Date());
      message.success('Traffic data refreshed');
    } catch (error) {
      message.error('Failed to refresh traffic');
    } finally {
      setTrafficRefreshing(false);
    }
  };

  // Auto-refresh every 15 minutes
  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(() => fetchDashboardData(false), 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const handleLogin = async (values) => {
    if (values.email === ADMIN_EMAIL && await adminLogin(values.email, values.password)) {
      sessionStorage.setItem('adminReportsAuth', 'true');
      setIsAuthenticated(true);
      message.success('Welcome to Founder Dashboard!');
    } else {
      message.error('Invalid credentials');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('adminReportsAuth');
    adminLogout();
    setIsAuthenticated(false);
  };

  const handleSendNudge = async (user) => {
    // Mark as sending immediately for instant UI feedback
    setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'sending' }));

    try {
      const response = await api.post('/api/admin/reports/send-nudge', {
        creator_id: user.creator_id,
        email: user.email
      }, getApiConfig());

      if (response.data.success) {
        setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'sent' }));
        message.success(`Nudge sent to ${user.email}`);
        // Refresh data to fetch any additional at-limit users
        // This ensures the list repopulates with remaining users
        fetchDashboardData(false);
      } else if (response.data.reason === 'cooldown') {
        setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'cooldown' }));
        message.warning(response.data.message || 'User was emailed recently (cron or manual)');
      } else if (response.data.reason === 'unsubscribed') {
        setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'unsubscribed' }));
        message.warning('User has unsubscribed from emails');
      } else if (response.data.reason === 'smtp_not_configured') {
        setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'default' }));
        message.info('Email service not configured - check SMTP env vars');
      } else {
        setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'default' }));
        message.error(response.data.message || 'Failed to send nudge');
      }
    } catch (error) {
      setNudgeSent(prev => ({ ...prev, [user.creator_id]: 'default' }));
      message.error('Failed to send nudge');
    }
  };

  // Filter out users who have been successfully nudged, on cooldown, or unsubscribed
  const allAtLimitUsers = data?.at_limit_users || [];
  const visibleAtLimitUsers = allAtLimitUsers.filter(
    user => !['sent', 'cooldown', 'unsubscribed'].includes(nudgeSent[user.creator_id])
  );
  const nudgedCount = Object.values(nudgeSent).filter(s => s === 'sent').length;
  const cooldownCount = Object.values(nudgeSent).filter(s => s === 'cooldown').length;
  const totalAtLimit = data?.at_limit_count || 0;

  // Pagination for at-limit users
  const totalPages = Math.ceil(visibleAtLimitUsers.length / AT_LIMIT_PER_PAGE) || 1;
  const safePage = Math.min(atLimitPage, totalPages);
  const paginatedAtLimitUsers = visibleAtLimitUsers.slice(
    (safePage - 1) * AT_LIMIT_PER_PAGE,
    safePage * AT_LIMIT_PER_PAGE
  );

  // Reset page if it becomes invalid (e.g., after filtering out nudged users)
  useEffect(() => {
    if (atLimitPage > totalPages && totalPages > 0) {
      setAtLimitPage(totalPages);
    }
  }, [atLimitPage, totalPages]);

  // Sparkline component (for health metrics with daily objects)
  const Sparkline = ({ data, color = 'black', isToday = false }) => {
    const maxVal = Math.max(...data.map(d => d.count), 1);
    return (
      <SparkRow>
        {data.map((d, i) => (
          <SparkBar
            key={i}
            style={{ height: `${Math.max((d.count / maxVal) * 100, 10)}%` }}
            $isToday={i === data.length - 1}
            $color={color}
          />
        ))}
      </SparkRow>
    );
  };

  // Traffic sparkline (for GA4 data - simple array of numbers)
  const TrafficSparkline = ({ data = [], color = '#0F0F0F' }) => {
    const maxVal = Math.max(...data, 1);
    return (
      <SparkRow>
        {data.map((val, i) => (
          <SparkBar
            key={i}
            style={{ height: `${Math.max((val / maxVal) * 100, 10)}%`, background: i === data.length - 1 ? color : '#F0F0F0' }}
          />
        ))}
      </SparkRow>
    );
  };

  // Login form
  if (!isAuthenticated) {
    return (
      <LoginContainer>
        <LoginCard>
          <LogoMark>N</LogoMark>
          <h2>Founder Dashboard</h2>
          <p>Enter admin credentials</p>
          <Form onFinish={handleLogin} layout="vertical">
            <Form.Item name="email" rules={[{ required: true }]}>
              <StyledInput prefix={<UserOutlined />} placeholder="Email" />
            </Form.Item>
            <Form.Item name="password" rules={[{ required: true }]}>
              <StyledInput.Password prefix={<LockOutlined />} placeholder="Password" />
            </Form.Item>
            <LoginButton type="submit">
              Login
            </LoginButton>
          </Form>
        </LoginCard>
      </LoginContainer>
    );
  }

  if (loading || !data) {
    return (
      <LoadingContainer>
        <LogoMark>N</LogoMark>
        <p>Loading dashboard...</p>
      </LoadingContainer>
    );
  }

  const { mrr, at_limit_users, at_limit_count, at_limit_last_month = 0, at_limit_change = 0, near_limit_count, health, traffic, funnel, this_month, top_brands = [], brands_by_category = [], ai_manager, onboarding_survey: survey, pace, trials, churn: churnKpi } = data;
  const ms = data.milestones || { goal: mrr.goal, scale: [0, 0.25, 0.5, 0.75, 1].map(q => Math.round(mrr.goal * q)), ladder: [] };
  const money = (n) => `$${Math.round(n || 0).toLocaleString()}`;
  const months = (m) => (m === null || m === undefined ? null : m < 1 ? '<1 mo' : `~${m} mo`);
  const pipelinePct = trials?.pipeline_mrr
    ? Math.min(((mrr.current + trials.pipeline_mrr) / (ms.goal || 1)) * 100, 100)
    : 0;
  const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '');

  // Calculate funnel percentages
  const calcPct = (num, denom) => denom > 0 ? Math.round((num / denom) * 100) : 0;
  const unlockedPct = calcPct(funnel.unlocked_brand, funnel.signed_up);
  const multiPct = calcPct(funnel.pitched_multiple, funnel.unlocked_brand);
  const subscribedPro = funnel.subscribed_pro ?? mrr.total_paid ?? 0;
  const proFromMultiPct = calcPct(subscribedPro, funnel.pitched_multiple);
  const neverUnlocked = Math.max(0, (funnel.signed_up || 0) - (funnel.unlocked_brand || 0));
  const unlockedOnceOnly = Math.max(0, (funnel.unlocked_brand || 0) - (funnel.pitched_multiple || 0));
  const multiNoPro = Math.max(0, (funnel.pitched_multiple || 0) - subscribedPro);

  return (
    <>
      {/* Header */}
      <Header>
        <Logo>
          <LogoMark>N</LogoMark>
          <LogoWord>new<span>collab</span></LogoWord>
        </Logo>
        <HeaderRight>
          <PeriodSelector
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
          >
            {PERIOD_OPTIONS.map(opt => (
              <option key={opt.key} value={opt.key}>{opt.label}</option>
            ))}
          </PeriodSelector>
          <Badge>{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Badge>
          <RefreshBtn onClick={() => fetchDashboardData(true)}>↻ Refresh</RefreshBtn>
          <RefreshBtn onClick={handleLogout}>Logout</RefreshBtn>
        </HeaderRight>
      </Header>

      <Main>
        {/* 1. THE GOAL - MRR Card */}
        <GoalCard>
          <GoalEyebrow>Your progress to ${mrr.goal.toLocaleString()} MRR</GoalEyebrow>
          <GoalRow>
            <GoalLeft>
              <GoalMRR>$<span>{mrr.current}</span></GoalMRR>
              <GoalTarget>Monthly Recurring Revenue</GoalTarget>
            </GoalLeft>
            <GoalRight>
              <GoalSubs>{mrr.total_paid}</GoalSubs>
              <GoalSubsLabel>Pro subscribers</GoalSubsLabel>
              <GoalNeeded>Need <strong>{mrr.subs_needed} more</strong> at ${mrr.pro_price}/mo</GoalNeeded>
            </GoalRight>
          </GoalRow>

          <ProgressWrap>
            <ProgressTrack>
              {pipelinePct > 0 && <PipelineFill style={{ width: `${pipelinePct}%` }} />}
              <ProgressFill style={{ width: `${mrr.progress_pct}%` }} />
            </ProgressTrack>
            <ProgressLabels>
              {ms.scale.map((v) => <span key={v}>{money(v)}</span>)}
            </ProgressLabels>
            {trials?.pipeline_mrr > 0 && (
              <PipelineNote>
                Light segment: +{money(trials.pipeline_mrr)} in active free trials ({money(trials.mrr_with_pipeline)} if all convert)
              </PipelineNote>
            )}
          </ProgressWrap>

          {ms.ladder?.length > 0 && (
            <UltimateRow>
              <UltimateLabel>Road to {money(ms.ultimate)} MRR · {ms.ultimate_pct}% · {ms.ultimate_subs_needed} more Pro subscribers</UltimateLabel>
              <LadderRow>
                {ms.ladder.map((step) => (
                  <LadderStep key={step.mrr} $reached={step.reached} $current={step.mrr === ms.goal}>
                    {step.mrr >= 1000 ? `$${step.mrr / 1000}k` : `$${step.mrr}`}
                  </LadderStep>
                ))}
              </LadderRow>
            </UltimateRow>
          )}

          <MilestoneRow>
            <Milestone>
              <MilestoneLabel>Growth pace (30 days)</MilestoneLabel>
              {pace ? (
                <>
                  <MilestoneVal>{pace.net_mrr_30d >= 0 ? '+' : '-'}{money(Math.abs(pace.net_mrr_30d))} MRR</MilestoneVal>
                  <MilestoneSub>
                    {pace.new_paid_30d} new paid · {pace.churned_30d} churned
                    {months(pace.months_to_goal) ? ` · ${money(ms.goal)} in ${months(pace.months_to_goal)} · ${money(ms.ultimate)} in ${months(pace.months_to_ultimate)}` : ' · not growing yet'}
                  </MilestoneSub>
                </>
              ) : (
                <MilestoneVal>—</MilestoneVal>
              )}
            </Milestone>
            <Milestone>
              <MilestoneLabel>Conversion rate</MilestoneLabel>
              <MilestoneVal>{mrr.conversion_rate}%</MilestoneVal>
              <MilestoneSub>Target: 2% industry avg</MilestoneSub>
            </Milestone>
            <Milestone>
              {/* Rolling 30 days (Dec 2026): the old card compared this month so far with all of last month. */}
              <MilestoneLabel>Hit free limit · 30 days</MilestoneLabel>
              {data.at_limit_30d ? (
                <>
                  <MilestoneVal style={{ color: '#F59E0B' }}>{data.at_limit_30d.hit}</MilestoneVal>
                  <MilestoneSub>
                    {data.at_limit_30d.upgraded} upgraded
                    {data.at_limit_30d.hit ? ` (${Math.round((data.at_limit_30d.upgraded / data.at_limit_30d.hit) * 100)}%)` : ''}
                    {' · '}{data.at_limit_30d.emailed} emailed · prev 30 days {data.at_limit_30d.prev_hit}
                  </MilestoneSub>
                </>
              ) : (
                <>
                  <MilestoneVal style={{ color: '#F59E0B' }}>{at_limit_count}</MilestoneVal>
                  <MilestoneSub>
                    {at_limit_change > 0 ? '+' : ''}{at_limit_change} vs last month ({at_limit_last_month})
                  </MilestoneSub>
                </>
              )}
            </Milestone>
            <Milestone>
              <MilestoneLabel>New signups</MilestoneLabel>
              <MilestoneVal>{this_month.signups}</MilestoneVal>
              <MilestoneSub>
                {(this_month.signups_change || 0) > 0 ? '+' : ''}{this_month.signups_change || 0} vs last month ({this_month.signups_last_month || 0})
              </MilestoneSub>
            </Milestone>
          </MilestoneRow>
        </GoalCard>

        {churnKpi && (
          <>
            <SectionLabel>Churn</SectionLabel>
            <TrafficGrid>
              <HealthCard>
                <HcLabel>Churn rate (30 days)</HcLabel>
                <HcValue $color={churnKpi.rate_30d != null && churnKpi.rate_30d > churnKpi.target_pct ? 'rose' : 'green'}>
                  {churnKpi.rate_30d != null ? `${churnKpi.rate_30d}%` : '—'}
                </HcValue>
                {churnKpi.change_pts != null ? (
                  <HcDelta $up={churnKpi.change_pts <= 0}>
                    {churnKpi.change_pts <= 0 ? '↓' : '↑'} {Math.abs(churnKpi.change_pts)} pts vs prior 30 days ({churnKpi.rate_prev_30d}%)
                  </HcDelta>
                ) : null}
                <HcRate>Target under {churnKpi.target_pct}% a month</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>MRR lost (30 days)</HcLabel>
                <HcValue $color={churnKpi.mrr_lost_30d ? 'rose' : undefined}>-{money(churnKpi.mrr_lost_30d)}</HcValue>
                <HcRate>{churnKpi.churned_30d} Pro cancel{churnKpi.churned_30d === 1 ? '' : 's'}</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Left in first month</HcLabel>
                <HcValue>{churnKpi.first_month_share != null ? `${churnKpi.first_month_share}%` : '—'}</HcValue>
                <HcRate>Of the last 30 days&apos; cancels: the first-month experience is the lever</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Retention (30 days)</HcLabel>
                <HcValue>{churnKpi.retention_30d != null ? `${churnKpi.retention_30d}%` : '—'}</HcValue>
                <HcRate>Paying customers who stayed</HcRate>
              </HealthCard>
            </TrafficGrid>
            {churnKpi.months?.length ? (
              <HealthCard style={{ marginBottom: 20 }}>
                <HcLabel>Monthly churn, last {churnKpi.months.length} months</HcLabel>
                <ChurnTrend months={churnKpi.months} target={churnKpi.target_pct} />
              </HealthCard>
            ) : null}
          </>
        )}

        {churn && (
          <>
            <SectionLabel>Pro cancels, last {churn.days} days</SectionLabel>
            <TrafficGrid>
              <HealthCard>
                <HcLabel>Never sent</HcLabel>
                <HcValue>{churn.cancels.never_sent}</HcValue>
                <HcRate>No Gmail, or no pitch went out in their last 30 days</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Sent, no replies</HcLabel>
                <HcValue>{churn.cancels.sent_no_replies}</HcValue>
                <HcRate>Polly delivered, brands didn&apos;t answer</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Had replies</HcLabel>
                <HcValue>{churn.cancels.had_replies}</HcValue>
                <HcRate>{churn.cancels.unknown ? `${churn.cancels.unknown} older cancels have no numbers` : 'Left after brands replied'}</HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Saved</HcLabel>
                <HcValue $color="green">{Object.values(churn.saves || {}).reduce((a, b) => a + b, 0)}</HcValue>
                <HcRate>
                  {Object.entries(churn.saves || {}).map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`).join(' · ') || 'None yet'}
                </HcRate>
              </HealthCard>
            </TrafficGrid>
          </>
        )}

        {trials && (
          <>
            <SectionLabel>Free trial (7 days)</SectionLabel>
            <TrafficGrid>
              <HealthCard>
                <HcLabel>Active trials</HcLabel>
                <HcValue>{trials.active}</HcValue>
                <HcDelta $up={trials.gmail_connected === trials.active}>
                  {trials.gmail_connected} Gmail connected · {trials.sending} sending
                  {trials.cancel_known ? ` · ${trials.cancel_scheduled} cancelled` : ''}
                </HcDelta>
              </HealthCard>
              <HealthCard>
                <HcLabel>Pipeline MRR</HcLabel>
                <HcValue $color="green">+{money(trials.pipeline_mrr)}</HcValue>
                <HcRate>
                  Expected +{money(trials.expected_mrr)} at {trials.expected_rate}%
                  {trials.expected_rate_basis === 'benchmark' ? ' (benchmark until 5 trials end)' : ' (our rate)'}
                </HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Trial to paid</HcLabel>
                <HcValue>{trials.conversion_rate === null ? '—' : `${trials.conversion_rate}%`}</HcValue>
                <HcRate>
                  {trials.ended
                    ? `${trials.converted} paid · ${trials.lost} cancelled${trials.payment_failing ? ` · ${trials.payment_failing} payment failing` : ''} · ${money(trials.mrr_from_trials)} MRR`
                    : trials.upcoming?.length
                      ? `First trials end ${shortDate(trials.upcoming[0].trial_ends)}`
                      : 'No trial has ended yet'}
                </HcRate>
              </HealthCard>
              <HealthCard>
                <HcLabel>Share of new Pro</HcLabel>
                <HcValue>{trials.period?.share_pct || 0}%</HcValue>
                <HcRate>
                  {trials.period?.started || 0} trials vs {trials.period?.paid_direct || 0} paid direct · {data.period?.label || 'this period'}
                </HcRate>
              </HealthCard>
            </TrafficGrid>
            {trials.upcoming?.length > 0 && (
              <TodayCard>
                <TodayHeader>
                  <TodayTitle>Trials ending soon</TodayTitle>
                  <TodaySubtitle>First charge is $19 on the end date unless they cancel.</TodaySubtitle>
                </TodayHeader>
                <BrandTable>
                  <BrandTableHead>
                    <tr>
                      <th>Creator</th>
                      <th>Ends</th>
                      <th>Gmail</th>
                      <th>Pitches sent</th>
                      <th>Outlook</th>
                    </tr>
                  </BrandTableHead>
                  <tbody>
                    {trials.upcoming.map((row) => (
                      <BrandTableRow key={row.creator_id}>
                        <td>{row.username ? `@${row.username}` : row.creator_id}</td>
                        <td>{shortDate(row.trial_ends)}</td>
                        <td>{row.gmail ? 'Connected' : 'Not connected'}</td>
                        <td>{row.sent || 0}</td>
                        <td>
                          {row.cancel_scheduled
                            ? 'Cancelled, ends at trial end'
                            : !row.gmail
                              ? 'At risk: no Gmail'
                              : row.sent
                                ? 'On track'
                                : 'Waiting for first send'}
                        </td>
                      </BrandTableRow>
                    ))}
                  </tbody>
                </BrandTable>
              </TodayCard>
            )}
          </>
        )}

        <SectionLabel>Polly beta</SectionLabel>
        <TrafficGrid>
          <HealthCard>
            <HcLabel>Opened Polly</HcLabel>
            <HcValue>{polly?.reach?.openers || 0}</HcValue>
            <HcDelta $up={(polly?.reach?.active_threads || 0) > 0}>
              {polly?.reach?.active_threads || 0} active threads · {polly?.chat?.turns || 0} turns
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Chat errors</HcLabel>
            <HcValue $color={(polly?.chat?.errors || 0) > 0 ? 'rose' : 'green'}>{polly?.chat?.errors || 0}</HcValue>
            <HcDelta $up={!(polly?.chat?.error_rate > 0)}>
              {polly?.chat?.error_rate || 0}% error rate
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Outcomes</HcLabel>
            <HcValue>{polly?.outcomes?.pitch_sent || 0}</HcValue>
            <HcDelta $up>
              {polly?.outcomes?.applied || 0} gifted applies, all creators · {polly?.outcomes?.kit_views || 0} kit views
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Polly chat, logged</HcLabel>
            <HcValue>
              {(polly?.cost?.priced_turns || 0) ? formatPollyUsd(polly.cost.gemini_usd ?? polly.cost.usd) : '$0.00'}
            </HcValue>
            <HcRate>{polly?.cost?.priced_turns || 0} replies</HcRate>
          </HealthCard>
        </TrafficGrid>

        <SectionLabel>Polly autopilot</SectionLabel>
        <TrafficGrid>
          <HealthCard>
            <HcLabel>Turned on</HcLabel>
            <HcValue>{polly?.autopilot?.enabled || 0}</HcValue>
            <HcDelta $up={(polly?.autopilot?.enabled || 0) > 0}>
              {polly?.autopilot?.paused || 0} paused
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Gmail connected</HcLabel>
            <HcValue>{polly?.autopilot?.gmail_live || 0}</HcValue>
            <HcDelta $up={(polly?.autopilot?.gmail_live || 0) > 0}>
              live connections
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Ready to send</HcLabel>
            <HcValue $color={(polly?.autopilot?.ready || 0) > 0 ? 'green' : undefined}>{polly?.autopilot?.ready || 0}</HcValue>
            <HcDelta $up={(polly?.autopilot?.ready || 0) > 0}>
              on, with Gmail
            </HcDelta>
          </HealthCard>
          <HealthCard>
            <HcLabel>Pitches sent</HcLabel>
            <HcValue>{polly?.autopilot?.sent || 0}</HcValue>
            <HcDelta $up={(polly?.autopilot?.sent || 0) > 0}>
              {polly?.autopilot?.sent_creators || 0} creators in this window
              {Object.keys(polly?.autopilot?.queue || {}).length
                ? ` · ${Object.entries(polly.autopilot.queue).map(([k, v]) => `${k} ${v}`).join(' · ')}`
                : ''}
            </HcDelta>
          </HealthCard>
        </TrafficGrid>
        {(polly?.autopilot?.creators || []).length > 0 && (
          <TodayCard>
            <TodayHeader>
              <TodayTitle>Autopilot accounts</TodayTitle>
              <TodaySubtitle>On means outreach is enabled. Ready means Gmail is connected too.</TodaySubtitle>
            </TodayHeader>
            <BrandTable>
              <BrandTableHead>
                <tr>
                  <th>Creator</th>
                  <th>Status</th>
                  <th>Gmail</th>
                  <th>Plan</th>
                  <th>Approved</th>
                  <th>Sent</th>
                </tr>
              </BrandTableHead>
              <tbody>
                {polly.autopilot.creators.map((row) => (
                  <BrandTableRow key={row.creator_id}>
                    <td>{row.username ? `@${row.username}` : row.creator_id}</td>
                    <td>{row.enabled ? 'On' : 'Paused'}</td>
                    <td>{row.gmail ? 'Connected' : 'Not connected'}</td>
                    <td>{row.pro ? 'Pro' : 'Free'}</td>
                    <td>{row.approved || 0}</td>
                    <td>{row.sent || 0}</td>
                  </BrandTableRow>
                ))}
              </tbody>
            </BrandTable>
          </TodayCard>
        )}

        {polly?.funnel?.steps?.length ? (
          <PollyConversion funnel={polly.funnel} cost={polly.cost} calls={polly.gemini_calls} />
        ) : null}

        {/* 2. TOP BRANDS BY PITCHES */}
        <SectionLabel style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Top brands by credits</span>
          <button
            onClick={() => setShowBrandsTable(!showBrandsTable)}
            style={{
              background: 'none',
              border: 'none',
              color: colors.text2,
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
              padding: '4px 8px'
            }}
          >
            {showBrandsTable ? '▼ Collapse' : '▶ Expand'}
          </button>
        </SectionLabel>

        {showBrandsTable && (
          <TodayCard>
            <TodayHeader>
              <TodayTitle>
                <span style={{ fontSize: 16 }}>🎯</span>
                Most credited brands
                <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, color: '#6B7280', background: '#F3F4F6', padding: '2px 8px', borderRadius: 12 }}>
                  {top_brands.length} brands
                </span>
              </TodayTitle>
              <TodaySubtitle>All-time credits used by creators</TodaySubtitle>
            </TodayHeader>

          {top_brands.length === 0 ? (
            <EmptyState>
              <strong>No credits used yet</strong>
              <p>When creators start using credits on brands, the top ones will appear here</p>
            </EmptyState>
          ) : (
            <BrandTable>
              <BrandTableHead>
                <tr>
                  <th style={{ width: '40%' }}>Brand</th>
                  <th>Credits</th>
                  <th>Saves</th>
                  <th>Pitches</th>
                </tr>
              </BrandTableHead>
              <tbody>
                {top_brands.map((brand, idx) => (
                  <BrandTableRow key={brand.brand_id}>
                    <td>
                      <BrandCell>
                        <BrandRank>{idx + 1}</BrandRank>
                        <BrandLogo
                          src={brand.logo_url || `https://logo.clearbit.com/${brand.brand_name?.toLowerCase().replace(/\s+/g, '')}.com`}
                          alt=""
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                        <BrandInfo>
                          <BrandName>{brand.brand_name}</BrandName>
                          {brand.category && <BrandCategory>{brand.category}</BrandCategory>}
                        </BrandInfo>
                      </BrandCell>
                    </td>
                    <td>
                      <StatValue $color={brand.unlock_count > 0 ? colors.rose : undefined}>
                        {brand.unlock_count || 0}
                      </StatValue>
                    </td>
                    <td>
                      <StatValue>{brand.saves || 0}</StatValue>
                    </td>
                    <td>
                      <StatValue $color={brand.pitch_count > 0 ? colors.violet : undefined}>
                        {brand.pitch_count || 0}
                      </StatValue>
                    </td>
                  </BrandTableRow>
                ))}
              </tbody>
            </BrandTable>
          )}
          </TodayCard>
        )}

        {/* 2.5. BRANDS BY CATEGORY */}
        <SectionLabel style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Brands by category</span>
          <button
            onClick={() => setShowCategoryTable(!showCategoryTable)}
            style={{
              background: 'none',
              border: 'none',
              color: colors.text2,
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
              padding: '4px 8px'
            }}
          >
            {showCategoryTable ? '▼ Collapse' : '▶ Expand'}
          </button>
        </SectionLabel>

        {showCategoryTable && (
          <TodayCard>
            <TodayHeader>
              <TodayTitle>
                <span style={{ fontSize: 16 }}>📊</span>
                Category breakdown
                <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, color: '#6B7280', background: '#F3F4F6', padding: '2px 8px', borderRadius: 12 }}>
                  {brands_by_category.length} categories
                </span>
              </TodayTitle>
              <TodaySubtitle>All-time credits and pitches by brand category</TodaySubtitle>
            </TodayHeader>

            {brands_by_category.length === 0 ? (
              <EmptyState>
                <strong>No category data yet</strong>
                <p>When creators start using credits on brands, category data will appear here</p>
              </EmptyState>
            ) : (
              <BrandTable>
                <BrandTableHead>
                  <tr>
                    <th style={{ width: '30%' }}>Category</th>
                    <th>Credits</th>
                    <th>Unique users</th>
                    <th>Pitches</th>
                    <th>Pitch rate</th>
                  </tr>
                </BrandTableHead>
                <tbody>
                  {brands_by_category.map((cat, idx) => {
                    const pitchRate = cat.unlock_count > 0 ? Math.round((cat.pitch_count / cat.unlock_count) * 100) : 0;
                    return (
                      <BrandTableRow key={cat.category}>
                        <td>
                          <BrandInfo>
                            <BrandName style={{ textTransform: 'capitalize' }}>
                              {cat.category || 'Uncategorized'}
                            </BrandName>
                          </BrandInfo>
                        </td>
                        <td>
                          <StatValue $color={cat.unlock_count > 50 ? colors.rose : undefined}>
                            {cat.unlock_count || 0}
                          </StatValue>
                        </td>
                        <td>
                          <StatValue>{cat.unique_users || 0}</StatValue>
                        </td>
                        <td>
                          <StatValue $color={cat.pitch_count > 0 ? colors.violet : undefined}>
                            {cat.pitch_count || 0}
                          </StatValue>
                        </td>
                        <td>
                          <ReplyRateBadge $rate={pitchRate}>
                            {pitchRate}%
                          </ReplyRateBadge>
                        </td>
                      </BrandTableRow>
                    );
                  })}
                </tbody>
              </BrandTable>
            )}
          </TodayCard>
        )}

        {/* 3. HEALTH PULSE */}
        <SectionLabel>
          {data.period?.label || 'This week'}'s health
          {data.period?.days > 7 && (
            <span style={{ fontWeight: 400, marginLeft: 6 }}>
              ({data.period.start_date} → {data.period.end_date})
            </span>
          )}
        </SectionLabel>

        <HealthGrid>
          <HealthCard>
            <HcLabel>New signups</HcLabel>
            <HcValue $color="black">{health.signups.this_week}</HcValue>
            <HcDelta $up={health.signups.change >= 0}>
              {health.signups.change >= 0 ? '↑' : '↓'} {health.signups.change >= 0 ? '+' : ''}{health.signups.change} vs prev period
            </HcDelta>
            <Sparkline data={health.signups.daily} color="black" />
          </HealthCard>

          <HealthCard>
            <HcLabel>Credits used</HcLabel>
            <HcValue $color="rose">{health.pitches.this_week}</HcValue>
            <HcDelta $up={health.pitches.change >= 0}>
              {health.pitches.change >= 0 ? '↑' : '↓'} {health.pitches.change >= 0 ? '+' : ''}{health.pitches.change} vs prev period
            </HcDelta>
            <Sparkline data={health.pitches.daily} color="rose" />
          </HealthCard>

          <HealthCard>
            <HcLabel>Active creators</HcLabel>
            <HcValue $color="green">{health.active_creators.this_week}</HcValue>
            <HcDelta $up={health.active_creators.change >= 0}>
              {health.active_creators.change >= 0 ? '↑' : '↓'} {health.active_creators.change >= 0 ? '+' : ''}{health.active_creators.change} vs prev period
            </HcDelta>
            <Sparkline data={health.active_creators.daily} color="green" />
          </HealthCard>
        </HealthGrid>

        {/* 3.5. TRAFFIC */}
        <SectionLabel style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>
            Traffic — last 30 days
            {traffic?.connected && <GA4Badge>● GA4 live</GA4Badge>}
            {traffic?.connected && traffic.cache_age_minutes !== undefined && (
              <span style={{ fontSize: 11, color: colors.text3, fontWeight: 400, marginLeft: 8 }}>
                updated {traffic.cache_age_minutes < 1 ? 'just now' : `${traffic.cache_age_minutes}m ago`}
              </span>
            )}
          </span>
          {traffic?.connected && (
            <RefreshBtn
              onClick={refreshTraffic}
              disabled={trafficRefreshing}
              style={{ fontSize: 12, padding: '4px 10px' }}
            >
              {trafficRefreshing ? '↻ Refreshing…' : '↻ Refresh'}
            </RefreshBtn>
          )}
        </SectionLabel>

        {!traffic || !traffic.connected ? (
          <NotConnectedBox>
            <strong>Connect GA4 to see traffic data.</strong><br />
            Add <code>GA4_PROPERTY_ID</code> and <code>GA4_SERVICE_ACCOUNT_PATH</code> to your environment variables,
            then grant the service account Viewer access in GA4 Admin → Property Access Management.
            See admintrafficdevbrief.md for full setup steps.
          </NotConnectedBox>
        ) : (
          <>
            <TrafficGrid>
              {/* New users — the only volume KPI that can become new MRR */}
              <HealthCard>
                <HcLabel>New users</HcLabel>
                <HcValue $color="black">{traffic.new_users_this_week?.toLocaleString()}</HcValue>
                <HcDelta $flat style={{ color: colors.text3 }}>
                  last 30 days
                </HcDelta>
                <TrafficSparkline data={traffic.daily_new_users || []} />
              </HealthCard>

              {/* Engagement rate — traffic quality vs bounce */}
              <HealthCard>
                <HcLabel>Engagement rate</HcLabel>
                <HcValue $color={traffic.engagement_rate >= 50 ? 'green' : 'rose'}>
                  {traffic.engagement_rate}%
                </HcValue>
                <HcDelta $up={traffic.engagement_rate >= 50}>
                  {traffic.engagement_rate >= 50 ? '↑ traffic is real' : 'Too many bounces'}
                </HcDelta>
                <TrafficTip>
                  {traffic.engaged_sessions?.toLocaleString()} engaged sessions
                  {traffic.engagement_rate < 50 && (
                    <span style={{ color: colors.rose, fontWeight: 700 }}> — Wrong audience or weak landing</span>
                  )}
                </TrafficTip>
              </HealthCard>

              {/* Visitor → signup rate */}
              <HealthCard>
                <HcLabel>Visitor → Signup</HcLabel>
                <HcValue $color={traffic.visitor_signup_rate >= 2 ? 'green' : 'rose'}>
                  {traffic.visitor_signup_rate}%
                </HcValue>
                <HcDelta $flat style={{ color: colors.text3 }}>
                  {traffic.signups_this_week} signups / {traffic.new_users_this_week?.toLocaleString()} new users
                </HcDelta>
                <TrafficTip>
                  Target: 2–3%
                  {traffic.visitor_signup_rate < 2 && (
                    <span style={{ color: colors.rose, fontWeight: 700 }}> — Improve signup CTA</span>
                  )}
                </TrafficTip>
              </HealthCard>

              {/* Organic search % */}
              <HealthCard>
                <HcLabel>Organic search</HcLabel>
                <HcValue $color="green">{traffic.organic_pct}%</HcValue>
                <HcDelta $up={traffic.organic_pct >= 25}>
                  {traffic.organic_pct >= 25 ? '↑ SEO working' : 'Grow organic traffic'}
                </HcDelta>
                <TrafficTip>
                  of all traffic
                  <span style={{ color: colors.green, fontWeight: 700 }}> — Best free acquisition</span>
                </TrafficTip>
              </HealthCard>
            </TrafficGrid>

            <TrafficBottom>
              {/* Traffic sources */}
              <TrafficPanel>
                <PanelTitle>Traffic sources</PanelTitle>
                {traffic.sources?.map(s => (
                  <SourceRow key={s.label}>
                    <SourceDot $color={SOURCE_COLORS[s.label] || colors.text3} />
                    <SourceLabel>{s.label}</SourceLabel>
                    <SourceTrack>
                      <SourceFill $pct={s.pct} $color={SOURCE_COLORS[s.label] || colors.text3} />
                    </SourceTrack>
                    <SourcePct $color={SOURCE_COLORS[s.label]}>{s.pct}%</SourcePct>
                  </SourceRow>
                ))}
              </TrafficPanel>

              {/* AI Manager completion */}
              <TrafficPanel>
                <PanelTitle>AI Manager completion</PanelTitle>
                {ai_manager && (
                  <>
                    <PageRow>
                      <PagePath>Optimized bio</PagePath>
                      <span>
                        <PageViews>{ai_manager.optimize_bio?.total || 0}</PageViews>
                        <span style={{ fontSize: 11, color: colors.text3, marginLeft: 6 }}>
                          (+{ai_manager.optimize_bio?.last_7d || 0} this week)
                        </span>
                      </span>
                    </PageRow>
                    <PageRow>
                      <PagePath>Built portfolio</PagePath>
                      <span>
                        <PageViews>{ai_manager.build_portfolio?.total || 0}</PageViews>
                        <span style={{ fontSize: 11, color: colors.text3, marginLeft: 6 }}>
                          (+{ai_manager.build_portfolio?.last_7d || 0} this week)
                        </span>
                      </span>
                    </PageRow>
                  </>
                )}
              </TrafficPanel>
            </TrafficBottom>
          </>
        )}

        {/* 4. FUNNEL */}
        <SectionLabel>Where you're losing people</SectionLabel>

        <FunnelCard>
          <FunnelTitle>Creator activation funnel — all time</FunnelTitle>
          <FunnelSteps>
            <FStep>
              <FLabel>Signed up</FLabel>
              <FBarTrack>
                <FBarFill style={{ width: '100%', background: 'var(--black)' }}>
                  {funnel.signed_up} creators
                </FBarFill>
              </FBarTrack>
              <FCount>{funnel.signed_up}</FCount>
            </FStep>

            <FDrop $good={unlockedPct >= 40}>↓ {unlockedPct}% used a credit — {unlockedPct >= 40 ? 'good' : 'needs work'}</FDrop>

            <FStep>
              <FLabel>Used a credit</FLabel>
              <FBarTrack>
                <FBarFill style={{ width: `${unlockedPct}%`, background: '#2563EB' }}>
                  {funnel.unlocked_brand}
                </FBarFill>
              </FBarTrack>
              <FCount>{funnel.unlocked_brand}</FCount>
            </FStep>

            <FDrop $good={multiPct >= 50}>↓ {multiPct}% used 3+ credits — {multiPct >= 50 ? 'sticky once started' : 'needs improvement'}</FDrop>

            <FStep>
              <FLabel>Used 3+ credits</FLabel>
              <FBarTrack>
                <FBarFill style={{ width: `${calcPct(funnel.pitched_multiple, funnel.signed_up)}%`, background: 'var(--rose)' }}>
                  {funnel.pitched_multiple}
                </FBarFill>
              </FBarTrack>
              <FCount>{funnel.pitched_multiple}</FCount>
            </FStep>

            <FDrop $good={proFromMultiPct >= 5}>↓ {proFromMultiPct}% of those subscribed Pro — {proFromMultiPct >= 5 ? 'converting' : 'this is the conversion problem'}</FDrop>

            <FStep>
              <FLabel>Subscribed Pro</FLabel>
              <FBarTrack>
                <FBarFill style={{ width: `${Math.max(calcPct(subscribedPro, funnel.signed_up), 1)}%`, background: 'var(--green)' }}>
                  {subscribedPro}
                </FBarFill>
              </FBarTrack>
              <FCount>{subscribedPro}</FCount>
            </FStep>
          </FunnelSteps>

          <InsightBox>
            <strong>The one thing to fix:</strong>{' '}
            {neverUnlocked >= unlockedOnceOnly && neverUnlocked >= multiNoPro
              ? `${neverUnlocked} signed up and never used a credit.`
              : unlockedOnceOnly >= multiNoPro
                ? `${unlockedOnceOnly} used 1 credit and never reached 3.`
                : `${multiNoPro} used 3+ credits and did not subscribe Pro.`}
            {' '}Funnel is signup → credit → 3 credits → Pro.
          </InsightBox>
        </FunnelCard>

        {/* 5. THIS MONTH */}
        <SectionLabel>This month</SectionLabel>

        <WeekGrid>
          <WeekCard>
            <WcTop>
              <WcLabel>Hot leads (at limit)</WcLabel>
              <WcDelta $up={at_limit_change >= 0}>
                {at_limit_change > 0 ? '+' : ''}{at_limit_change} vs last month
              </WcDelta>
            </WcTop>
            <WcValue style={{ color: 'var(--amber)' }}>{at_limit_count}</WcValue>
            <WcSub>Used all 3 free credits this month · {at_limit_last_month} last month</WcSub>
          </WeekCard>

          <WeekCard>
            <WcTop>
              <WcLabel>Almost there (2/3)</WcLabel>
              <WcDelta>watch them</WcDelta>
            </WcTop>
            <WcValue style={{ color: 'var(--black)' }}>{near_limit_count}</WcValue>
            <WcSub>2 of 3 credits used this month — will convert next</WcSub>
          </WeekCard>

          <WeekCard>
            <WcTop>
              <WcLabel>Credits used this month</WcLabel>
              <WcDelta $up>↑ vs last month</WcDelta>
            </WcTop>
            <WcValue>{this_month.pitches}</WcValue>
            <WcSub>This month · {this_month.unique_pitch_users} unique creators used a credit (all time)</WcSub>
          </WeekCard>

          <WeekCard>
            <WcTop>
              <WcLabel>New signups</WcLabel>
              <WcDelta $up={(this_month.signups_change || 0) >= 0}>
                {(this_month.signups_change || 0) > 0 ? '+' : ''}{this_month.signups_change || 0} vs last month
              </WcDelta>
            </WcTop>
            <WcValue>{this_month.signups}</WcValue>
            <WcSub>This month · {this_month.signups_last_month || 0} last month · {this_month.total_signups} total</WcSub>
          </WeekCard>
        </WeekGrid>

        {/* 6. ONBOARDING SURVEY */}
        <SectionLabel>What new creators told us</SectionLabel>
        <FunnelCard>
          <FunnelTitle>
            Onboarding survey
            {survey?.completed ? (
              <span style={{ fontWeight: 500, color: colors.text3, fontSize: 12 }}>
                {survey.completed} completed · {survey.skipped} skipped
                {survey.signups_30d ? ` · ${survey.completion_rate_30d}% of last-30-day signups` : ''}
              </span>
            ) : null}
          </FunnelTitle>

          {!survey || survey.completed < 1 ? (
            <div style={{ fontSize: 13, color: colors.text2, lineHeight: 1.6 }}>
              No completed surveys yet. Answers show up here after new creators finish
              (or skip) the 3-question onboarding survey.
            </div>
          ) : (
            <>
              <TrafficGrid>
                <HealthCard>
                  <HcLabel>Completed</HcLabel>
                  <HcValue $color="black">{survey.completed}</HcValue>
                  <HcDelta $flat style={{ color: colors.text3 }}>
                    {survey.completed_30d} in last 30 days
                  </HcDelta>
                </HealthCard>
                <HealthCard>
                  <HcLabel>Skipped</HcLabel>
                  <HcValue $color={survey.skip_rate_30d >= 40 ? 'rose' : 'black'}>
                    {survey.skipped}
                  </HcValue>
                  <HcDelta $flat style={{ color: colors.text3 }}>
                    {survey.skip_rate_30d}% of last-30-day signups
                  </HcDelta>
                </HealthCard>
                <HealthCard>
                  <HcLabel>Who they are</HcLabel>
                  <HcValue $color="black" style={{ fontSize: 18, letterSpacing: '-0.4px', lineHeight: 1.25 }}>
                    {survey.segments[0]?.label?.split('—')[0]?.trim() || '—'}
                  </HcValue>
                  <HcDelta $flat style={{ color: colors.text3 }}>
                    {survey.segments[0]?.pct ?? 0}% of completed surveys
                  </HcDelta>
                </HealthCard>
                <HealthCard>
                  <HcLabel>Biggest pain</HcLabel>
                  <HcValue $color="rose" style={{ fontSize: 18, letterSpacing: '-0.4px', lineHeight: 1.25 }}>
                    {survey.pains[0]?.label || '—'}
                  </HcValue>
                  <HcDelta $flat style={{ color: colors.text3 }}>
                    {survey.pains[0]?.pct ?? 0}% named this
                  </HcDelta>
                </HealthCard>
              </TrafficGrid>

              <InsightBox>
                <strong>{survey.insights?.headline}</strong>
                <div style={{ marginTop: 8 }}>
                  <div><strong>Who:</strong> {survey.insights?.who}</div>
                  <div><strong>Want:</strong> {survey.insights?.want}</div>
                  <div><strong>Pain:</strong> {survey.insights?.pain}</div>
                </div>
                <div style={{ marginTop: 10 }}>
                  <strong>Do this next:</strong> {survey.insights?.action}
                </div>
                {survey.insights?.caution && (
                  <div style={{ marginTop: 8, opacity: 0.85 }}>
                    {survey.insights.caution}
                  </div>
                )}
              </InsightBox>

              <SurveyCols>
                <div>
                  <PanelTitle>Who they are</PanelTitle>
                  {(survey.segments || []).map((s) => (
                    <SourceRow key={s.value}>
                      <SurveyBarLabel>{s.label}</SurveyBarLabel>
                      <SourceTrack>
                        <SourceFill $pct={s.pct} $color={colors.black} />
                      </SourceTrack>
                      <SourcePct $color={colors.black}>{s.pct}%</SourcePct>
                    </SourceRow>
                  ))}
                </div>
                <div>
                  <PanelTitle>What they want</PanelTitle>
                  {(survey.intents || []).map((s) => (
                    <SourceRow key={s.value}>
                      <SurveyBarLabel>{s.label}</SurveyBarLabel>
                      <SourceTrack>
                        <SourceFill $pct={s.pct} $color={colors.violet} />
                      </SourceTrack>
                      <SourcePct $color={colors.violet}>{s.pct}%</SourcePct>
                    </SourceRow>
                  ))}
                </div>
                <div>
                  <PanelTitle>What’s painful</PanelTitle>
                  {(survey.pains || []).map((s) => (
                    <SourceRow key={s.value}>
                      <SurveyBarLabel>{s.label}</SurveyBarLabel>
                      <SourceTrack>
                        <SourceFill $pct={s.pct} $color={colors.rose} />
                      </SourceTrack>
                      <SourcePct $color={colors.rose}>{s.pct}%</SourcePct>
                    </SourceRow>
                  ))}
                </div>
              </SurveyCols>

              {survey.others?.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <PanelTitle>They wrote this themselves</PanelTitle>
                  {survey.others.map((o, i) => (
                    <OtherRow key={`${o.created_at}-${i}`}>
                      {o.intent_other ? <div><strong>Want:</strong> {o.intent_other}</div> : null}
                      {o.pain_other ? <div><strong>Pain:</strong> {o.pain_other}</div> : null}
                    </OtherRow>
                  ))}
                </div>
              )}
            </>
          )}
        </FunnelCard>

      </Main>
    </>
  );
};

// ============================================================================
// STYLED COMPONENTS
// ============================================================================

// Animations
const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
`;

// Header
const Header = styled.div`
  background: #fff;
  border-bottom: 1px solid ${colors.border};
  padding: 0 28px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 50;
`;

const Logo = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
`;

const LogoMark = styled.div`
  width: 26px;
  height: 26px;
  background: ${colors.black};
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 900;
  font-size: 13px;
`;

const LogoWord = styled.span`
  font-size: 14px;
  font-weight: 800;
  letter-spacing: -0.3px;
  span { color: ${colors.rose}; }
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Badge = styled.span`
  background: ${colors.bg};
  border: 1px solid ${colors.border};
  border-radius: 20px;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  color: ${colors.text2};
`;

const RefreshBtn = styled.button`
  padding: 6px 14px;
  border-radius: 8px;
  border: 1px solid ${colors.border};
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: ${colors.text2};
  &:hover { background: ${colors.bg}; }
`;

const PeriodSelector = styled.select`
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid ${colors.border};
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: ${colors.text};
  outline: none;

  &:hover { border-color: ${colors.text3}; }
  &:focus { border-color: ${colors.rose}; }
`;

// Main
const Main = styled.div`
  max-width: 860px;
  margin: 0 auto;
  padding: 28px 24px 80px;
  background: ${colors.bg};
  min-height: calc(100vh - 54px);

  --rose: ${colors.rose};
  --black: ${colors.black};
  --violet: ${colors.violet};
  --green: ${colors.green};
  --amber: ${colors.amber};
  --text-3: ${colors.text3};
`;

// Goal Card
const GoalCard = styled.div`
  background: ${colors.black};
  border-radius: 20px;
  padding: 28px 32px;
  margin-bottom: 20px;
  color: #fff;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: -60px;
    right: -60px;
    width: 220px;
    height: 220px;
    background: radial-gradient(circle, rgba(225,29,72,.35) 0%, transparent 70%);
    pointer-events: none;
  }
`;

const GoalEyebrow = styled.div`
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  opacity: 0.5;
  margin-bottom: 10px;
`;

const GoalRow = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 20px;
`;

const GoalLeft = styled.div``;

const GoalMRR = styled.div`
  font-size: 52px;
  font-weight: 900;
  letter-spacing: -2px;
  line-height: 1;
  span { color: ${colors.rose}; }
`;

const GoalTarget = styled.div`
  font-size: 14px;
  opacity: 0.5;
  margin-top: 5px;
`;

const GoalRight = styled.div`
  text-align: right;
`;

const GoalSubs = styled.div`
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.5px;
`;

const GoalSubsLabel = styled.div`
  font-size: 12px;
  opacity: 0.5;
  margin-top: 2px;
`;

const GoalNeeded = styled.div`
  font-size: 12px;
  color: rgba(255,255,255,.6);
  margin-top: 4px;
  strong { color: rgba(255,255,255,.9); }
`;

// Progress bar
const ProgressWrap = styled.div`
  margin-bottom: 10px;
`;

const ProgressTrack = styled.div`
  position: relative;
  height: 10px;
  background: rgba(255,255,255,.12);
  border-radius: 10px;
  overflow: hidden;
`;

const ProgressFill = styled.div`
  position: absolute;
  inset: 0 auto 0 0;
  height: 100%;
  border-radius: 10px;
  background: linear-gradient(90deg, ${colors.rose}, #f472b6);
  transition: width 0.6s ease;
`;

const PipelineFill = styled.div`
  position: absolute;
  inset: 0 auto 0 0;
  height: 100%;
  border-radius: 10px;
  background: rgba(244,114,182,.35);
  transition: width 0.6s ease;
`;

const PipelineNote = styled.div`
  margin-top: 6px;
  font-size: 11px;
  color: #f9a8d4;
`;

const UltimateRow = styled.div`
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`;

const UltimateLabel = styled.div`
  font-size: 12px;
  opacity: 0.7;
`;

const LadderRow = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
`;

const LadderStep = styled.span`
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid ${props => props.$current ? '#f472b6' : 'rgba(255,255,255,.15)'};
  background: ${props => props.$reached ? 'rgba(244,114,182,.25)' : 'transparent'};
  color: ${props => props.$reached || props.$current ? '#fff' : 'rgba(255,255,255,.45)'};
`;

const ProgressLabels = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 11px;
  opacity: 0.5;
`;

// Milestones
const MilestoneRow = styled.div`
  display: flex;
  gap: 10px;
  margin-top: 16px;
  flex-wrap: wrap;
`;

const Milestone = styled.div`
  background: rgba(255,255,255,.07);
  border: 1px solid rgba(255,255,255,.1);
  border-radius: 10px;
  padding: 10px 14px;
  flex: 1;
`;

const MilestoneLabel = styled.div`
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  opacity: 0.5;
  margin-bottom: 4px;
`;

const MilestoneVal = styled.div`
  font-size: 16px;
  font-weight: 800;
`;

const MilestoneSub = styled.div`
  font-size: 11px;
  opacity: 0.5;
  margin-top: 2px;
`;

// Section Label
const SectionLabel = styled.div`
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: ${colors.text3};
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  gap: 8px;

  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: ${colors.border};
  }
`;

// Today Card
const TodayCard = styled.div`
  background: #fff;
  border: 1px solid ${colors.border};
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 20px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
`;

const TodayHeader = styled.div`
  padding: 14px 20px;
  border-bottom: 1px solid ${colors.border};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const TodayTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 7px;
`;

const AmberDot = styled.div`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${colors.amber};
  animation: ${pulse} 2s infinite;
  flex-shrink: 0;
`;

const TodaySubtitle = styled.div`
  font-size: 12px;
  color: ${colors.text3};
`;

const UserRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid #F5F5F5;
  transition: background 0.1s;

  &:last-child { border-bottom: none; }
  &:hover { background: #FAFAFA; }
`;

const Avatar = styled.div`
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(135deg, #D97706, #F59E0B);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 13px;
  flex-shrink: 0;
`;

const UserInfo = styled.div`
  flex: 1;
`;

const UserName = styled.div`
  font-size: 13px;
  font-weight: 700;
`;

const UserDetail = styled.div`
  font-size: 11px;
  color: ${colors.text3};
  margin-top: 1px;
`;

const UserStat = styled.div`
  text-align: right;
  margin-right: 14px;
`;

const UserPitches = styled.div`
  font-size: 13px;
  font-weight: 800;
  color: ${colors.amber};
`;

const UserLimit = styled.div`
  font-size: 10px;
  color: ${colors.text3};
`;

const HitLimitDate = styled.div`
  font-size: 11px;
  font-weight: 600;
  color: ${props => props.$urgent ? colors.rose : colors.text3};
  background: ${props => props.$urgent ? '#FEF2F2' : '#F3F4F6'};
  border: 1px solid ${props => props.$urgent ? '#FECACA' : 'transparent'};
  padding: 4px 8px;
  border-radius: 6px;
  margin-right: 8px;
  white-space: nowrap;
`;

const NudgeBtn = styled.button`
  padding: 7px 14px;
  border-radius: 8px;
  background: ${props => {
    if (props.$state === 'sent') return colors.green;
    if (props.$state === 'cooldown') return colors.text3;
    return colors.amber;
  }};
  color: #fff;
  border: none;
  font-size: 12px;
  font-weight: 700;
  cursor: ${props => props.$state !== 'default' ? 'default' : 'pointer'};
  white-space: nowrap;
  transition: opacity 0.15s;

  &:hover { opacity: ${props => props.$state !== 'default' ? 1 : 0.85}; }
`;

const EmptyState = styled.div`
  padding: 28px 20px;
  text-align: center;
  color: ${colors.text3};
  font-size: 13px;

  strong {
    display: block;
    font-size: 15px;
    font-weight: 700;
    color: ${colors.text2};
    margin-bottom: 4px;
  }
`;

// Pagination
const PaginationRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-top: 1px solid #F0F0F0;
  background: #FAFAFA;
`;

const PaginationInfo = styled.div`
  font-size: 12px;
  color: ${colors.text3};
`;

const PaginationButtons = styled.div`
  display: flex;
  gap: 8px;
`;

const PaginationBtn = styled.button`
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid ${colors.border};
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: ${colors.text2};
  transition: all 0.15s;

  &:hover:not(:disabled) {
    background: ${colors.bg};
    border-color: ${colors.text3};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

// Brand Table
const BrandTable = styled.table`
  width: 100%;
  border-collapse: collapse;
`;

const BrandTableHead = styled.thead`
  th {
    text-align: left;
    padding: 10px 16px;
    font-size: 11px;
    font-weight: 700;
    color: ${colors.text3};
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border-bottom: 1px solid ${colors.border};
    background: #FAFAFA;
  }
`;

const BrandTableRow = styled.tr`
  td {
    padding: 12px 16px;
    border-bottom: 1px solid #F5F5F5;
    vertical-align: middle;
  }
  &:last-child td { border-bottom: none; }
  &:hover { background: #FAFAFA; }
`;

const BrandCell = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const BrandRank = styled.span`
  font-size: 12px;
  font-weight: 700;
  color: ${colors.text3};
  min-width: 20px;
`;

const BrandLogo = styled.img`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  object-fit: contain;
  background: #F5F5F5;
  flex-shrink: 0;
`;

const BrandInfo = styled.div`
  min-width: 0;
`;

const BrandName = styled.div`
  font-size: 13px;
  font-weight: 700;
  color: ${colors.text};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const BrandCategory = styled.div`
  font-size: 11px;
  color: ${colors.text3};
  margin-top: 1px;
`;

const StatValue = styled.div`
  font-size: 14px;
  font-weight: 700;
  color: ${props => props.$color || (props.$muted ? colors.text3 : colors.text)};
`;

const ReplyRateBadge = styled.span`
  display: inline-block;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  background: ${props => {
    if (props.$rate >= 20) return '#ECFDF5';
    if (props.$rate >= 10) return '#FEF3C7';
    return '#F3F4F6';
  }};
  color: ${props => {
    if (props.$rate >= 20) return colors.green;
    if (props.$rate >= 10) return colors.amber;
    return colors.text3;
  }};
`;

// Health Grid
const HealthGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 20px;

  @media (max-width: 640px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const HealthCard = styled.div`
  background: #fff;
  border: 1px solid ${colors.border};
  border-radius: 14px;
  padding: 18px 20px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
`;

const HcLabel = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: ${colors.text3};
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 8px;
`;

const HcValue = styled.div`
  font-size: 30px;
  font-weight: 900;
  letter-spacing: -1px;
  margin-bottom: 4px;
  color: ${props => {
    switch(props.$color) {
      case 'green': return colors.green;
      case 'rose': return colors.rose;
      default: return colors.black;
    }
  }};
`;

const HcDelta = styled.div`
  font-size: 12px;
  font-weight: 600;
  color: ${props => props.$up ? colors.green : colors.rose};
`;

const HcRate = styled.div`
  font-size: 12px;
  font-weight: 600;
  color: ${colors.text3};
  margin-top: 4px;
`;

// Sparkline
const SparkRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 32px;
  margin-top: 10px;
`;

const SparkBar = styled.div`
  flex: 1;
  border-radius: 2px 2px 0 0;
  background: ${props => {
    if (!props.$isToday) return '#F0F0F0';
    switch(props.$color) {
      case 'green': return colors.green;
      case 'rose': return colors.rose;
      default: return colors.black;
    }
  }};
  min-height: 3px;
`;

// Funnel
const FunnelCard = styled.div`
  background: #fff;
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 20px 24px;
  margin-bottom: 20px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
`;

const FunnelTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  gap: 7px;
`;

const FunnelSteps = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const FStep = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
`;

const FLabel = styled.div`
  width: 130px;
  font-size: 12px;
  font-weight: 600;
  color: ${colors.text2};
  flex-shrink: 0;

  @media (max-width: 640px) {
    width: 90px;
    font-size: 11px;
  }
`;

const FBarTrack = styled.div`
  flex: 1;
  height: 26px;
  background: #F5F5F7;
  border-radius: 6px;
  overflow: hidden;
`;

const FBarFill = styled.div`
  height: 100%;
  border-radius: 6px;
  display: flex;
  align-items: center;
  padding-left: 10px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
`;

const FCount = styled.div`
  width: 40px;
  text-align: right;
  font-size: 14px;
  font-weight: 800;
  flex-shrink: 0;
`;

const FDrop = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0 3px 144px;
  font-size: 11px;
  font-weight: 600;
  color: ${props => props.$good ? colors.green : colors.rose};

  @media (max-width: 640px) {
    padding-left: 104px;
  }
`;

const InsightBox = styled.div`
  margin-top: 16px;
  padding: 12px 16px;
  background: #FFF7ED;
  border: 1px solid #FDE68A;
  border-radius: 10px;
  font-size: 12.5px;
  color: #92400E;
  line-height: 1.5;

  strong { font-weight: 700; }
`;

// Week Grid
const WeekGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 20px;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

const WeekCard = styled.div`
  background: #fff;
  border: 1px solid ${colors.border};
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
`;

const WcTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 6px;
`;

const WcLabel = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: ${colors.text3};
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const WcValue = styled.div`
  font-size: 28px;
  font-weight: 900;
  letter-spacing: -1px;
`;

const WcSub = styled.div`
  font-size: 11px;
  color: ${colors.text3};
`;

const WcDelta = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: ${props => props.$up ? colors.green : colors.text3};
`;

// Traffic Section
const TrafficGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 12px;

  @media (max-width: 760px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const TrafficBottom = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 20px;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

const TrafficPanel = styled.div`
  background: #fff;
  border: 1px solid ${colors.border};
  border-radius: 14px;
  padding: 18px 20px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
`;

const PanelTitle = styled.div`
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 14px;
`;

const SourceRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  &:last-child { margin-bottom: 0; }
`;

const SourceDot = styled.div`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${props => props.$color};
  flex-shrink: 0;
`;

const SourceLabel = styled.div`
  font-size: 12px;
  font-weight: 600;
  color: ${colors.text2};
  width: 80px;
  flex-shrink: 0;
`;

const SourceTrack = styled.div`
  flex: 1;
  height: 8px;
  background: #F0F0F0;
  border-radius: 4px;
  overflow: hidden;
`;

const SourceFill = styled.div`
  height: 100%;
  border-radius: 4px;
  background: ${props => props.$color};
  width: ${props => props.$pct}%;
  transition: width 0.6s ease;
`;

const SourcePct = styled.div`
  font-size: 12px;
  font-weight: 800;
  color: ${props => props.$color || colors.text};
  width: 34px;
  text-align: right;
  flex-shrink: 0;
`;

const SurveyCols = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 22px;
  margin-top: 18px;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

const SurveyBarLabel = styled.div`
  font-size: 11px;
  font-weight: 600;
  color: ${colors.text2};
  width: 148px;
  flex-shrink: 0;
  line-height: 1.3;
`;

const OtherRow = styled.div`
  font-size: 13px;
  color: ${colors.text2};
  padding: 8px 0;
  border-bottom: 1px solid #F5F5F5;
  line-height: 1.5;
  &:last-child { border-bottom: none; }
  strong { color: ${colors.text}; font-weight: 700; }
`;

const PageRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
  border-bottom: 1px solid #F5F5F5;
  &:last-child { border-bottom: none; }
`;

const PagePath = styled.span`
  font-size: 12px;
  font-weight: 600;
  color: ${colors.text2};
  font-family: monospace;
`;

const PageViews = styled.span`
  font-size: 12px;
  font-weight: 800;
`;

const ConvertsBadge = styled.span`
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 20px;
  background: #ECFDF5;
  color: ${colors.green};
  margin-left: 6px;
`;

const GA4Badge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #EFF6FF;
  border: 1px solid #BFDBFE;
  border-radius: 20px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 700;
  color: #1D4ED8;
  margin-left: 8px;
  text-transform: none;
  letter-spacing: 0;
`;

const NotConnectedBox = styled.div`
  background: #EFF6FF;
  border: 1px solid #BFDBFE;
  border-radius: 12px;
  padding: 16px 20px;
  margin-bottom: 20px;
  font-size: 13px;
  color: #1E3A5F;
  line-height: 1.6;

  strong { font-weight: 700; }
  code {
    background: rgba(37,99,235,.1);
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 600;
  }
`;

const TrafficTip = styled.div`
  margin-top: 10px;
  font-size: 11px;
  color: ${colors.text3};
  line-height: 1.5;
`;

// Login
const LoginContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #0F0F0F 0%, #1a1a2e 100%);
`;

const LoginCard = styled.div`
  background: white;
  padding: 48px;
  border-radius: 16px;
  box-shadow: 0 10px 40px rgba(0,0,0,0.3);
  text-align: center;
  width: 400px;

  h2 { margin: 16px 0 8px 0; }
  p { color: ${colors.text3}; margin-bottom: 24px; }
`;

const StyledInput = styled(Input)`
  height: 44px;
  border-radius: 8px;
`;

const LoginButton = styled.button`
  width: 100%;
  height: 44px;
  border-radius: 8px;
  border: none;
  background: ${colors.black};
  color: white;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 0.15s;

  &:hover { opacity: 0.9; }
`;

const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: ${colors.bg};
  gap: 16px;

  p { color: ${colors.text3}; }
`;

export default AdminReports;

// Churn trend
const ChurnChart = styled.div`
  display: grid;
  gap: 10px;
`;
const ChurnPlot = styled.div`
  position: relative;
  height: 170px;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: end;
  padding-top: 22px;
  border-bottom: 1px solid ${colors.border};
`;
const ChurnTarget = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  border-top: 1.5px dashed ${colors.text3};
  pointer-events: none;
  span {
    position: absolute;
    right: 0;
    top: -18px;
    font-size: 11px;
    font-weight: 600;
    color: ${colors.text2};
    background: ${colors.surface};
    padding-left: 4px;
  }
`;
const ChurnCol = styled.div`
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  outline: none;
  cursor: default;
  &:hover > div:nth-last-child(2), &:focus > div:nth-last-child(2) { opacity: 1; transform: translate(-50%, 0); }
`;
const ChurnBar = styled.div`
  width: min(44px, 70%);
  border-radius: 4px 4px 0 0;
  background: ${(p) => (p.$partial
    ? `repeating-linear-gradient(135deg, ${colors.rose}55 0 4px, ${colors.rose}22 4px 8px)`
    : colors.rose)};
  ${(p) => (p.$partial ? `box-shadow: inset 0 0 0 1.5px ${colors.rose};` : '')}
`;
const ChurnValue = styled.div`
  font-size: 12px;
  font-weight: 800;
  color: ${colors.text};
  margin-bottom: 4px;
`;
const ChurnTip = styled.div`
  position: absolute;
  bottom: calc(100% - 12px);
  left: 50%;
  transform: translate(-50%, 4px);
  opacity: 0;
  transition: opacity 0.12s, transform 0.12s;
  pointer-events: none;
  z-index: 2;
  min-width: 170px;
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  background: ${colors.black};
  color: #fff;
  font-size: 12px;
  line-height: 1.35;
  box-shadow: 0 8px 20px rgba(0,0,0,.18);
  span { color: rgba(255,255,255,.75); }
`;
const ChurnMonth = styled.div`
  position: absolute;
  bottom: -22px;
  font-size: 11.5px;
  font-weight: 600;
  color: ${colors.text2};
  white-space: nowrap;
`;
const ChurnFoot = styled.div`
  margin-top: 22px;
  font-size: 12px;
  color: ${colors.text3};
`;
