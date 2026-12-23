import React, { useState, useEffect, useMemo, useRef } from 'react';

import dayjs from 'dayjs';
import {
  Table,
  Card,
  Button,
  Modal,
  Form,
  InputNumber,
  Select,
  Radio,
  Input,
  Checkbox,
  Space,
  Tag,
  Typography,
  Divider,
  DatePicker,
  Alert,
  Row,
  Col,
  Spin,


  message,
  Tooltip,
  Badge,

  
} from 'antd';
import {
  UserOutlined,
  DollarOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  ShopOutlined,
  CalendarOutlined,
  CalendarTwoTone,
  DownloadOutlined,
  PrinterOutlined,
  InfoCircleOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  BankOutlined,
  ReloadOutlined,
  SearchOutlined,
  MoneyCollectOutlined,
  PlusOutlined,
  TrophyOutlined,
  CloseOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import api from '../Api';
import LoadingOverlay from './Loading';
import './VendorPaymentManagement.css';

const { Title, Text } = Typography;
const { Option } = Select;

const getDepositConsumptionAppliedGroups = record => {
  const values = record?.new_values || {};
  const appliedTo = Array.isArray(values.applied_to) ? values.applied_to : [];
  const recordedAppliedMonths = Array.isArray(values.applied_months) ? values.applied_months : [];
  const appliedMonths = recordedAppliedMonths.length
    ? recordedAppliedMonths
    : appliedTo.flatMap(item => (
      (Array.isArray(item.months) ? item.months : []).map(month => ({ ...item, ...month }))
    ));
  const monthOrder = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const groups = appliedMonths.reduce((result, item) => {
    const key = `${item.year}-${item.month}`;
    if (!result[key]) {
      result[key] = {
        year: Number(item.year),
        month: item.month,
        amount: 0,
        items: [],
      };
    }
    result[key].amount += Number(item.amount) || 0;
    result[key].items.push(item);
    return result;
  }, {});

  return Object.values(groups).sort((left, right) => (
    left.year - right.year
    || monthOrder.indexOf(left.month) - monthOrder.indexOf(right.month)
  ));
};

const VendorPaymentManagement = () => {
  const [vendors, setVendors] = useState([]);
  const [vendorAnalysisBalances, setVendorAnalysisBalances] = useState({});
  const [vendorAnalysisErrors, setVendorAnalysisErrors] = useState({});
  const [vendorTablePagination, setVendorTablePagination] = useState({ current: 1, pageSize: 10 });
  const [vendorTableVisibleIds, setVendorTableVisibleIds] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [bulkPaymentModal, setBulkPaymentModal] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [selectedRentals, setSelectedRentals] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [paymentForm] = Form.useForm();
  const [processingPayment, setProcessingPayment] = useState(false);
  const [bulkPaymentAmount, setBulkPaymentAmount] = useState(null);
  const [bulkPaymentType, setBulkPaymentType] = useState('daily');
  const [useBulkPayment, setUseBulkPayment] = useState(false);
  const [paymentBreakdownTrigger, setPaymentBreakdownTrigger] = useState({});
  const [bulkPaymentMode, setBulkPaymentMode] = useState(false);
  const [bulkPaymentData, setBulkPaymentData] = useState({
    paymentType: 'daily',
    amount: 0,
    customAmount: false
  });
  const [orNumber, setOrNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(dayjs()); // Default to today
  const [confirmationModal, setConfirmationModal] = useState(false);
  const [pendingPaymentData, setPendingPaymentData] = useState(null);
  const [stallRenderKey, setStallRenderKey] = useState(0);
  const [monthlyBreakdownModal, setMonthlyBreakdownModal] = useState(false);
  const [selectedVendorForBreakdown, setSelectedVendorForBreakdown] = useState(null);
  const [monthSelectionModal, setMonthSelectionModal] = useState(false);
  const [selectedVendorForMonthPayment, setSelectedVendorForMonthPayment] = useState(null);
  const [monthPaymentAnalysisLoading, setMonthPaymentAnalysisLoading] = useState(false);
  const monthPaymentAnalysisRequestId = useRef(0);
  const [selectedMonths, setSelectedMonths] = useState([]);
  const [selectedMonthsYear, setSelectedMonthsYear] = useState(dayjs().year());
  const [customPaymentAmount, setCustomPaymentAmount] = useState('');
  const getMonthPaymentAllocation = (amount, monthIndexes) => {
    let remainingCents = Math.round((Number(amount) || 0) * 100);
    const selectedMonthIndexes = new Set(monthIndexes);
    const currentMonth = new Date().getMonth();

    return (selectedVendorForMonthPayment?.monthly_balances || []).map((monthData, monthIndex) => {
      if (!selectedMonthIndexes.has(monthIndex) || monthIndex > currentMonth) {
        return 0;
      }

      const balanceCents = Math.round(Math.max(0, Number(monthData.balance) || 0) * 100);
      const allocatedCents = Math.min(remainingCents, balanceCents);
      remainingCents -= allocatedCents;
      return allocatedCents / 100;
    });
  };
  const selectedMonthsAllocationPreview = getMonthPaymentAllocation(
    customPaymentAmount,
    selectedMonths
  );
  const availableMonthsTotalBalance = (selectedVendorForMonthPayment?.monthly_balances || [])
    .reduce((total, monthData, monthIndex) => (
      monthIndex <= new Date().getMonth()
        ? total + Math.max(0, Number(monthData.balance) || 0)
        : total
    ), 0);
  const selectedMonthsTotalBalance = selectedMonths.reduce((sum, monthIndex) => (
    sum + (Number(selectedVendorForMonthPayment?.monthly_balances?.[monthIndex]?.balance) || 0)
  ), 0);
  const selectedMonthsLabel = selectedMonths
    .map(monthIndex => selectedVendorForMonthPayment?.monthly_balances?.[monthIndex]?.month)
    .filter(Boolean)
    .map(month => `${month} ${selectedMonthsYear}`)
    .join(', ');
  const [pastYearPaymentModalVisible, setPastYearPaymentModalVisible] = useState(false);
  const [pastYearPaymentVendor, setPastYearPaymentVendor] = useState(null);
  const [pastYearPaymentYear, setPastYearPaymentYear] = useState(dayjs().year() - 1);
  const [pastYearPaymentBalances, setPastYearPaymentBalances] = useState(null);
  const [pastYearPaymentRentalIds, setPastYearPaymentRentalIds] = useState([]);
  const [pastYearPaymentAmount, setPastYearPaymentAmount] = useState('');
  const [pastYearPaymentOrNumber, setPastYearPaymentOrNumber] = useState('');
  const [pastYearPaymentDate, setPastYearPaymentDate] = useState(dayjs());
  const [pastYearBalancesLoading, setPastYearBalancesLoading] = useState(false);
  const [pastYearPaymentSaving, setPastYearPaymentSaving] = useState(false);
  const [useDeposit, setUseDeposit] = useState(false);
  const [selectedPaymentForDeposit, setSelectedPaymentForDeposit] = useState(null);
  const [depositConsumptionModal, setDepositConsumptionModal] = useState(false);
  const [customDepositAmount, setCustomDepositAmount] = useState('');
  const [depositAmountMode, setDepositAmountMode] = useState('full');
  const [selectedMonthsForDeposit, setSelectedMonthsForDeposit] = useState([]);
  const [depositMonthlyBreakdown, setDepositMonthlyBreakdown] = useState([]);
  const [depositMonthlyBreakdownLoading, setDepositMonthlyBreakdownLoading] = useState(false);
  const [depositMonthlyBreakdownError, setDepositMonthlyBreakdownError] = useState('');
  const depositMonthlyBreakdownRequestId = useRef(0);
  const [depositReportVisible, setDepositReportVisible] = useState(false);
  const [selectedDepositConsumption, setSelectedDepositConsumption] = useState(null);
  const [depositReportRows, setDepositReportRows] = useState([]);
  const [depositReportLoading, setDepositReportLoading] = useState(false);
  const [depositReportPagination, setDepositReportPagination] = useState({
    current: 1,
    pageSize: 25,
    total: 0,
  });
  const [unoccupiedPaymentModal, setUnoccupiedPaymentModal] = useState(false);
  const [selectedUnoccupiedRental, setSelectedUnoccupiedRental] = useState(null);
  const [unoccupiedPaymentAmount, setUnoccupiedPaymentAmount] = useState(0);
  const [unoccupiedOrNumber, setUnoccupiedOrNumber] = useState('');
  const [unoccupiedPaymentDate, setUnoccupiedPaymentDate] = useState(dayjs());
  const [processingUnoccupiedPayment, setProcessingUnoccupiedPayment] = useState(false);
  const [unoccupiedBalanceLoading, setUnoccupiedBalanceLoading] = useState(false);
  const [analysisStallBalances, setAnalysisStallBalances] = useState({});
  const [multiplePaymentModalVisible, setMultiplePaymentModalVisible] = useState(false);
  const [multiplePaymentConfirmationVisible, setMultiplePaymentConfirmationVisible] = useState(false);
  const [multiplePaymentVendor, setMultiplePaymentVendor] = useState(null);
  const [multiplePaymentRentalIds, setMultiplePaymentRentalIds] = useState([]);
  const [multiplePaymentRows, setMultiplePaymentRows] = useState([]);
  const [multiplePaymentSaving, setMultiplePaymentSaving] = useState(false);

  useEffect(() => {
    fetchVendors();
    
  }, []);



  // Format date helper
  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const month = months[date.getMonth()];
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    return `${month},${day},${year}`;
  };

  const fetchVendors = async () => {
    setLoading(true);
    try {
      // Add cache-busting parameter
      const response = await api.get('/vendor-payments?t=' + Date.now());

      setVendorAnalysisBalances({});
      setVendorAnalysisErrors({});
      setVendorTableVisibleIds(null);
      setVendors(response.data.data);
    } catch (error) {
      message.error('Failed to fetch vendors');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  };

  const createMultiplePaymentRow = () => ({
    id: `${Date.now()}-${Math.random()}`,
    payment_date: dayjs().format('YYYY-MM-DD'),
    or_number: '',
    amount: null,
    electricity_amount: 0,
  });

  const openMultiplePaymentForm = (vendor) => {
    setMultiplePaymentVendor(vendor);
    setMultiplePaymentRentalIds([]);
    setMultiplePaymentRows([createMultiplePaymentRow()]);
    setMultiplePaymentModalVisible(true);
  };

  const closeMultiplePaymentForm = () => {
    setMultiplePaymentModalVisible(false);
    setMultiplePaymentConfirmationVisible(false);
    setMultiplePaymentVendor(null);
    setMultiplePaymentRentalIds([]);
    setMultiplePaymentRows([]);
    setMultiplePaymentSaving(false);
  };

  const updateMultiplePaymentRow = (rowId, field, value) => {
    setMultiplePaymentRows(rows => rows.map(row => (
      row.id === rowId ? { ...row, [field]: value } : row
    )));
  };

  const handleReviewMultiplePayments = () => {
    if (!multiplePaymentVendor || multiplePaymentRentalIds.length === 0) {
      message.error('Please select at least one stall before continuing.');
      return;
    }

    const paymentDates = multiplePaymentRows.map(row => row.payment_date).filter(Boolean);
    if (new Set(paymentDates).size !== paymentDates.length) {
      message.error('Each payment must have a different payment date.');
      return;
    }

    const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
    if (multiplePaymentRows.some(row => row.payment_date >= tomorrow)) {
      message.error('Payment dates cannot be later than today.');
      return;
    }

    const hasInvalid = multiplePaymentRows.some(row =>
      !String(row.payment_date || '').trim()
      || !String(row.or_number || '').trim()
      || (Number(row.amount || 0) + Number(row.electricity_amount || 0)) < 1
      || Number(row.electricity_amount || 0) < 0
    );
    if (multiplePaymentRows.length === 0 || hasInvalid) {
      message.error('Complete the date and OR number for every row, and enter at least ₱1 in rent or electricity.');
      return;
    }

    setMultiplePaymentConfirmationVisible(true);
  };

  const handleSaveMultiplePayments = async () => {
    if (!multiplePaymentVendor || multiplePaymentRentalIds.length === 0 || multiplePaymentRows.length === 0) {
      message.error('Select at least one stall and add a payment row.');
      return;
    }

    setMultiplePaymentSaving(true);
    try {
      const response = await api.post('/vendor-payments/multiple', {
        vendor_id: multiplePaymentVendor.id,
        rental_ids: multiplePaymentRentalIds,
        payments: multiplePaymentRows.map(row => ({
          payment_date: row.payment_date,
          or_number: String(row.or_number).trim(),
          amount: Number(row.amount),
          electricity_amount: Number(row.electricity_amount) || 0,
        })),
      });

      const imported = response.data?.summary?.imported ?? 0;
      const skipped = response.data?.summary?.skipped_duplicates ?? 0;
      message.success(`${imported} payment${imported === 1 ? '' : 's'} saved${skipped ? `; ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}.`);
      closeMultiplePaymentForm();
      fetchVendors();
    } catch (error) {
      console.error('Saving multiple payments failed:', error);
      message.error(error.response?.data?.message || 'Failed to save payments.');
    } finally {
      setMultiplePaymentSaving(false);
    }
  };

  const handlePaySelectedMonths = async (vendor) => {
    const requestId = monthPaymentAnalysisRequestId.current + 1;
    const year = dayjs().year();
    monthPaymentAnalysisRequestId.current = requestId;
    setSelectedVendorForMonthPayment(vendor);
    setSelectedMonths([]);
    setSelectedMonthsYear(year);
    setPaymentDate(dayjs());
    setOrNumber('');
    setCustomPaymentAmount('');
    setMonthSelectionModal(true);
    setMonthPaymentAnalysisLoading(true);

    try {
      const response = await api.get(`/vendor-analysis/vendor/${vendor.id}`, {
        params: { year, include_payment_details: false },
      });
      if (requestId !== monthPaymentAnalysisRequestId.current) return;
      if (!Array.isArray(response.data?.monthly_breakdown)) {
        throw new Error('Vendor Analysis did not return monthly balances.');
      }

      setSelectedVendorForMonthPayment({
        ...vendor,
        monthly_balances: response.data.monthly_breakdown,
      });
      setVendorAnalysisBalances(previous => ({
        ...previous,
        [vendor.id]: response.data.monthly_breakdown,
      }));
      setVendorAnalysisErrors(previous => {
        const next = { ...previous };
        delete next[vendor.id];
        return next;
      });
    } catch (error) {
      if (requestId !== monthPaymentAnalysisRequestId.current) return;
      setMonthSelectionModal(false);
      setSelectedVendorForMonthPayment(null);
      message.error(error.response?.data?.message || error.message || 'Failed to load Vendor Analysis balances.');
    } finally {
      if (requestId === monthPaymentAnalysisRequestId.current) {
        setMonthPaymentAnalysisLoading(false);
      }
    }
  };

  const loadPastYearBalances = async (vendorId, year) => {
    setPastYearBalancesLoading(true);
    setPastYearPaymentBalances(null);
    try {
      const { data } = await api.get(`/vendor-payments/prior-year-balances/${vendorId}`, {
        params: { year },
      });
      setPastYearPaymentBalances(data);
    } catch (error) {
      message.error(error.response?.data?.message || 'Failed to load past-year balances.');
    } finally {
      setPastYearBalancesLoading(false);
    }
  };

  const openPastYearPayment = (vendor) => {
    const defaultYear = dayjs().year() - 1;
    setPastYearPaymentVendor(vendor);
    setPastYearPaymentYear(defaultYear);
    setPastYearPaymentRentalIds([]);
    setPastYearPaymentAmount('');
    setPastYearPaymentOrNumber('');
    setPastYearPaymentDate(dayjs());
    setPastYearPaymentModalVisible(true);
    loadPastYearBalances(vendor.id, defaultYear);
  };

  const handlePastYearChange = (year) => {
    if (!year || !pastYearPaymentVendor) return;
    setPastYearPaymentYear(year);
    setPastYearPaymentRentalIds([]);
    setPastYearPaymentAmount('');
    loadPastYearBalances(pastYearPaymentVendor.id, year);
  };

  const getPastYearRentals = () => pastYearPaymentBalances?.rentals || [];

  const getSelectedPastYearRentals = () => getPastYearRentals().filter(
    (rental) => pastYearPaymentRentalIds.includes(rental.rental_id)
  );

  const getPastYearTotalBalance = () => getSelectedPastYearRentals().reduce(
    (total, rental) => total + Number(rental.total_balance || 0),
    0
  );

  const getPastYearMonthlyBalances = () => {
    const selectedRentals = getSelectedPastYearRentals();
    const referenceMonths = selectedRentals[0]?.monthly_balances || [];

    return referenceMonths.map((month, monthIndex) => selectedRentals.reduce((totals, rental) => {
      const rentalMonth = rental.monthly_balances?.[monthIndex];
      totals.monthly_rate += Number(rentalMonth?.monthly_rate || 0);
      totals.payment += Number(rentalMonth?.payment || 0);
      totals.balance += Math.max(0, Number(rentalMonth?.balance || 0));
      return totals;
    }, {
      ...month,
      monthly_rate: 0,
      payment: 0,
      balance: 0,
    }));
  };

  const getPastYearAllocationPreview = () => {
    let remainingCents = Math.round(Number(pastYearPaymentAmount || 0) * 100);

    return getPastYearMonthlyBalances().map((month) => {
      const monthBalanceCents = Math.round(Math.max(0, Number(month.balance || 0)) * 100);
      const allocatedCents = Math.min(remainingCents, monthBalanceCents);
      remainingCents -= allocatedCents;
      return allocatedCents / 100;
    });
  };

  const handleSavePastYearPayment = async () => {
    if (!pastYearPaymentVendor || !pastYearPaymentBalances) {
      message.error('Load the vendor balance before recording a payment.');
      return;
    }
    if (getSelectedPastYearRentals().length === 0) {
      message.error('Select at least one stall this payment should apply to.');
      return;
    }
    if (!pastYearPaymentOrNumber.trim() || !pastYearPaymentDate) {
      message.error('Enter the OR number and actual payment date.');
      return;
    }
    if (pastYearPaymentYear >= pastYearPaymentDate.year()) {
      message.error('The balance year must be earlier than the payment date year.');
      return;
    }

    const totalBalance = getPastYearTotalBalance();
    const amount = Number(pastYearPaymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      message.error('Enter a payment amount greater than zero.');
      return;
    }
    if (totalBalance > 0 && amount > totalBalance + 0.001) {
      message.error('The payment cannot exceed the selected stalls’ past-year balance.');
      return;
    }

    setPastYearPaymentSaving(true);
    try {
      const { data } = await api.post(
        `/vendor-payments/prior-year-payments/${pastYearPaymentVendor.id}`,
        {
          applied_year: pastYearPaymentYear,
          rental_ids: pastYearPaymentRentalIds,
          amount,
          or_number: pastYearPaymentOrNumber.trim(),
          payment_date: pastYearPaymentDate.format('YYYY-MM-DD'),
        }
      );

      message.success(data.unapplied
        ? `Payment recorded in ${data.payment_year} collections. No past-year balance was due, so it was not allocated to a balance.`
        : `Payment recorded in ${data.payment_year} and applied across the selected stalls' ${data.applied_year} balances.`);
      setPastYearPaymentModalVisible(false);
      fetchVendors({ showLoading: false });
    } catch (error) {
      message.error(error.response?.data?.message || 'Failed to save the past-year payment.');
    } finally {
      setPastYearPaymentSaving(false);
    }
  };

  const handleMonthSelection = (monthIndex) => {
    const currentMonth = new Date().getMonth();

    if (monthIndex > currentMonth) {
      message.warning('Cannot select future months for payment');
      return;
    }
    
    setSelectedMonths(prev => {
      const isSelecting = !prev.includes(monthIndex);
      const newSelection = isSelecting 
        ? [...prev, monthIndex]
        : prev.filter(m => m !== monthIndex);

      return newSelection;
    });
  };

  const handleCustomPaymentAmountChange = (value) => {
    setCustomPaymentAmount(value);

    const amount = Number(value);
    if (!value.trim() || !Number.isFinite(amount) || amount <= 0) {
      return;
    }

    const monthIndexes = (selectedVendorForMonthPayment?.monthly_balances || [])
      .map((monthData, monthIndex) => (
        monthIndex <= new Date().getMonth() && Number(monthData.balance) > 0
          ? monthIndex
          : null
      ))
      .filter(monthIndex => monthIndex !== null);
    const allocation = getMonthPaymentAllocation(amount, monthIndexes);
    setSelectedMonths(allocation.reduce((months, allocatedAmount, monthIndex) => {
      if (allocatedAmount > 0) months.push(monthIndex);
      return months;
    }, []));
  };

  const handlePaySelectedMonthsBalance = async () => {
    if (selectedMonths.length === 0) {
      message.error('Please select at least one month to pay');
      return;
    }
    if (!paymentDate || !paymentDate.isValid()) {
      message.error('Please select the date the payment was received.');
      return;
    }

    const activeRentals = selectedVendorForMonthPayment.rentals?.filter(
      rental => !rental.is_unoccupied
    ) || [];

    if (activeRentals.length === 0) {
      message.error('No active stalls are available for this vendor.');
      return;
    }

    // Calculate total balance for selected months
    const paymentAmount = customPaymentAmount.trim()
      ? Number(customPaymentAmount)
      : selectedMonthsTotalBalance;

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      message.error('Please enter a valid payment amount');
      return;
    }
    if (paymentAmount > selectedMonthsTotalBalance) {
      message.error('The payment amount cannot exceed the selected months’ outstanding balance.');
      return;
    }

    // Prepare payment data
    const paymentData = {
      applied_year: selectedMonthsYear,
      selected_months: selectedMonths,
      rental_ids: activeRentals.map(rental => rental.rental_id),
      or_number: orNumber.trim(),
      payment_date: paymentDate.format('YYYY-MM-DD'),
      custom_amount: customPaymentAmount.trim() ? paymentAmount : null,
    };

    setProcessingPayment(true);
    try {
      const response = await api.post(`/vendor-payments/selected-months/${selectedVendorForMonthPayment.id}`, paymentData);
      
      if (response.data.success) {
        message.success(
          `Payment recorded on ${paymentDate.format('MMMM D, YYYY')} and applied to ${selectedMonthsLabel}.`
        );
        setMonthSelectionModal(false);
        setOrNumber('');
        setPaymentDate(dayjs());
        setSelectedMonths([]);
        setCustomPaymentAmount(''); // Reset custom amount
        fetchVendors({ showLoading: false }); // Refresh data without blocking the screen
      } else {
        message.error('Failed to process selected months payment');
      }
    } catch (error) {
      console.error('Selected months payment error:', error);
      message.error(error.response?.data?.message || 'Failed to process selected months payment');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleMonthlyBreakdown = (vendor) => {
    setSelectedVendorForBreakdown(vendor);
    setMonthlyBreakdownModal(true);
  };

  const handleBulkPayment = (vendor) => {
    setSelectedVendor(vendor);
    setSelectedRentals([]);
    setBulkPaymentModal(true);
    setBulkPaymentMode(false);
    setOrNumber(''); // Reset OR number
    setPaymentDate(dayjs()); // Reset payment date to today
    setBulkPaymentData({
      paymentType: 'daily',
      amount: 0,
      customAmount: false
    });
    paymentForm.resetFields();
  };

  const getUnoccupiedRentalGroups = (vendor, balanceOverrides = analysisStallBalances) => {
    const groups = new Map();

    (vendor?.rentals || []).forEach((rental) => {
      const balanceCents = Math.round(Number(rental.remaining_balance || 0) * 100);
      if (!rental.is_unoccupied || balanceCents <= 0) return;

      const sectionName = String(rental.section_name ?? '').trim();
      const stallNumber = String(rental.stall_number ?? '').trim();
      const key = JSON.stringify([sectionName.toLowerCase(), stallNumber.toLowerCase()]);
      const group = groups.get(key) || {
        key,
        section_name: sectionName,
        stall_number: stallNumber,
        rentals: [],
        balanceCents: 0,
      };

      group.rentals.push(rental);
      group.balanceCents += balanceCents;
      groups.set(key, group);
    });

    return Array.from(groups.values())
      .map(({ balanceCents, ...group }) => ({
        ...group,
        remaining_balance: Object.prototype.hasOwnProperty.call(balanceOverrides, group.key)
          ? Number(balanceOverrides[group.key]) || 0
          : balanceCents / 100,
      }))
      .filter(group => group.remaining_balance > 0);
  };

  const openUnoccupiedPayment = async (vendor) => {
    setSelectedVendor(vendor);
    setAnalysisStallBalances({});
    setSelectedUnoccupiedRental(null);
    setUnoccupiedPaymentAmount(0);
    setUnoccupiedOrNumber('');
    setUnoccupiedPaymentDate(dayjs());
    setUnoccupiedPaymentModal(true);
    setUnoccupiedBalanceLoading(true);

    try {
      const response = await api.get(`/vendor-analysis/vendor/${vendor.id}`, {
        params: { year: dayjs().year(), include_payment_details: false },
      });
      const balanceOverrides = {};
      response.data.section_breakdown?.forEach(section => {
        (section.stall_balances || []).forEach(stall => {
          const key = JSON.stringify([
            String(section.section_name ?? '').trim().toLowerCase(),
            String(stall.stall_number ?? '').trim().toLowerCase(),
          ]);
          balanceOverrides[key] = Number(stall.remaining_balance) || 0;
        });
      });
      setAnalysisStallBalances(balanceOverrides);
      const rentalGroups = getUnoccupiedRentalGroups(vendor, balanceOverrides);
      const initialRentalGroup = rentalGroups.length === 1 ? rentalGroups[0] : null;
      setSelectedUnoccupiedRental(initialRentalGroup);
      setUnoccupiedPaymentAmount(Number(initialRentalGroup?.remaining_balance) || 0);
    } catch (error) {
      const rentalGroups = getUnoccupiedRentalGroups(vendor, {});
      const initialRentalGroup = rentalGroups.length === 1 ? rentalGroups[0] : null;
      setSelectedUnoccupiedRental(initialRentalGroup);
      setUnoccupiedPaymentAmount(Number(initialRentalGroup?.remaining_balance) || 0);
      message.warning('Unable to load Vendor Analysis balances. Using saved rental balances instead.');
    } finally {
      setUnoccupiedBalanceLoading(false);
    }
  };

  const handleUnoccupiedPayment = async () => {
    if (!selectedUnoccupiedRental?.rentals?.length || Number(unoccupiedPaymentAmount) <= 0) {
      message.warning('Enter a payment amount greater than zero.');
      return;
    }

    setProcessingUnoccupiedPayment(true);
    try {
      const response = await api.post(
        '/rented/settle-unoccupied-balances',
        {
          rental_ids: selectedUnoccupiedRental.rentals.map(rental => rental.rental_id),
          amount: Number(unoccupiedPaymentAmount),
          or_number: unoccupiedOrNumber.trim() || null,
          payment_date: unoccupiedPaymentDate?.format('YYYY-MM-DD'),
        }
      );
      message.success(response.data.message || 'Payment recorded.');
      setUnoccupiedPaymentModal(false);
      setSelectedUnoccupiedRental(null);
      fetchVendors();
    } catch (error) {
      message.error(error.response?.data?.message || 'Failed to record payment.');
    } finally {
      setProcessingUnoccupiedPayment(false);
    }
  };

  const handleRentalSelection = (rentalId, checked) => {
    const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);

    if (rental?.is_unoccupied) {
      message.warning('Removed rentals can only be paid through Pay Balance.');
      return;
    }

    if (checked && rental && isStallAlreadyPaidWithAdvance(rental)) {
      const today = new Date();
      const dueDate = new Date(rental.next_due_date);
      const dueDateStr = dueDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      
      message.warning(`This stall has an active advance payment and cannot be paid until ${dueDateStr}. Next due date: ${dueDateStr}`);
      return;
    }

    setSelectedRentals(prev =>
      checked
        ? [...prev, rentalId]
        : prev.filter(id => id !== rentalId)
    );
  };

  const handleSelectAllRentals = (vendorRentals, checked) => {
    if (checked) {
      // Only select rentals that don't have active advance payments
      const eligibleRentals = vendorRentals.filter(rental => !rental.is_unoccupied && !isStallAlreadyPaidWithAdvance(rental));
      setSelectedRentals(eligibleRentals.map(r => r.rental_id));
    } else {
      setSelectedRentals([]);
      setBulkPaymentAmount(null);
      setBulkPaymentType('daily');
      setBulkPaymentMode(false);
      paymentForm.resetFields();
    }
  };

  const isStallAlreadyPaidWithAdvance = (rental) => {
    const paidToday = rental.paid_today || false;
    const remainingBalance = parseFloat(rental.remaining_balance) || 0;
    const hasAdvancePayment = rental.status === 'advance';
    const nextDueDate = rental.next_due_date;

    // Check if stall has active advance payment and next due date is in the future
    if (hasAdvancePayment && nextDueDate) {
      const today = new Date();
      const dueDate = new Date(nextDueDate);
      
      // If next due date is after today, advance is still active
      if (dueDate > today) {
        return true;
      }
    }

    return paidToday && remainingBalance === 0 && hasAdvancePayment;
  };

  const detectPaymentType = (amount, balance, dailyRent, paidToday = false, isMonthly = false, monthlyRent = 0) => {
    if (!amount || amount <= 0) return isMonthly ? 'monthly' : 'daily';

    // For monthly stalls, check against monthly rent
    if (isMonthly) {
      if (amount === monthlyRent) return 'monthly';
      if (amount > monthlyRent) return 'advance';
      return 'partial';
    }

    // For daily stalls (existing logic)
    if (amount === dailyRent) return 'daily';
    
    const fullyPaidAmount = balance + (paidToday ? 0 : dailyRent);
    const advanceAmount = balance + (paidToday ? 0 : dailyRent) + dailyRent;
    
    if (amount > advanceAmount) return 'advance';
    if (amount >= fullyPaidAmount) return 'fully paid';
    return 'partial';
  };

  const handleAmountChange = (rentalId, amount) => {
    const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
    if (!rental) return;

    const isMonthly = rental.is_monthly || false;
    const monthlyRent = parseFloat(rental.monthly_rent) || 0;

    const paymentType = detectPaymentType(
      amount, 
      rental.remaining_balance || 0, 
      rental.daily_rent || 0,
      rental.paid_today || false,
      isMonthly,
      monthlyRent
    );
    paymentForm.setFieldsValue({
      [`payment_type_${rentalId}`]: paymentType,
      [`amount_${rentalId}`]: amount
    });

    // Trigger payment breakdown re-render
    setPaymentBreakdownTrigger(prev => ({
      ...prev,
      [rentalId]: Date.now()
    }));
  };

  const handlePaymentTypeChange = (rentalId, paymentType) => {
    const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
    if (!rental) return;

    let amount = 0;
    const paidToday = rental.paid_today || false;
    const dailyRent = parseFloat(rental.daily_rent) || 0;
    const monthlyRent = parseFloat(rental.monthly_rent) || 0;
    const remainingBalance = parseFloat(rental.remaining_balance) || 0;
    const isMonthly = rental.is_monthly || false;

    switch (paymentType) {
      case 'monthly':
        // Monthly payment: use monthly rent
        amount = monthlyRent;
        break;
      case 'daily':
        // Daily payment: only pay for today, don't deduct missed days
        amount = dailyRent;
        break;
      case 'fully paid':
        // Fully paid: cover missed days + pay today (if not already paid today)
        amount = remainingBalance + (paidToday ? 0 : dailyRent);
        break;
      case 'partial':
        // Keep current amount or set to default (daily rent or monthly rent)
        const currentAmount = paymentForm.getFieldValue([`amount_${rentalId}`]);
        amount = currentAmount ? parseFloat(currentAmount) : (isMonthly ? monthlyRent : dailyRent);
        break;
      case 'advance':
        if (isMonthly) {
          // For monthly stalls: monthly rent + advance
          amount = monthlyRent + (monthlyRent || 0); // Add one month as advance
        } else {
          // For daily stalls: today's due + balance + 1 day advance (daily rent)
          // If already paid today: balance + 1 day advance
          amount = paidToday ? (remainingBalance + dailyRent) : (dailyRent + remainingBalance + dailyRent);
        }
        break;
      default:
        amount = isMonthly ? monthlyRent : dailyRent;
    }

    // Ensure amount is a number
    amount = parseFloat(amount) || 0;

    paymentForm.setFieldsValue({
      [`payment_type_${rentalId}`]: paymentType,
      [`amount_${rentalId}`]: amount
    });

    // Trigger payment breakdown re-render
    setPaymentBreakdownTrigger(prev => ({
      ...prev,
      [rentalId]: Date.now()
    }));
  };

  const calculatePaymentBreakdown = (rentalId) => {
    const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
    if (!rental) return null;

    // Check if this is a monthly stall
    const isMonthly = rental.is_monthly || false;
    const monthlyRent = parseFloat(rental.monthly_rent) || 0;

    // If in bulk mode, use the divided amount instead of form value
    let amount = 0;
    let paymentType = isMonthly ? 'monthly' : 'daily';
    
    if (bulkPaymentMode && bulkPaymentData.amount > 0) {
      // Check if this is a daily/monthly payment scenario
      const dailyRent = parseFloat(rental.daily_rent || 0);
      const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
      
      if (isMonthly) {
        // For monthly stalls, use monthly rent
        if (bulkPaymentData.paymentType === 'monthly' || bulkPaymentData.paymentType === 'daily') {
          amount = monthlyRent;
          paymentType = 'monthly';
        } else {
          // For other payment types, divide the total amount with rounding adjustment
          const rentalIndex = selectedRentals.indexOf(rentalId);
          const baseAmount = bulkPaymentData.amount / selectedRentals.length;
          const roundedBaseAmount = Math.round(baseAmount * 100) / 100;
          
          // Calculate total rounding error
          const totalRoundedAmount = roundedBaseAmount * selectedRentals.length;
          const roundingError = Math.round((bulkPaymentData.amount - totalRoundedAmount) * 100) / 100;
          
          // Apply rounding adjustment to the last stall
          amount = rentalIndex === selectedRentals.length - 1 ? 
            Math.round((roundedBaseAmount + roundingError) * 100) / 100 : 
            roundedBaseAmount;
          
          // Determine payment type for monthly stall
          const tolerance = 0.01;
          if (Math.abs(amount - monthlyRent) <= tolerance) {
            paymentType = 'monthly';
          } else if (amount > monthlyRent + tolerance) {
            paymentType = 'advance';
          } else {
            paymentType = 'partial';
          }
        }
      } else {
        // For daily stalls (existing logic)
        if (bulkPaymentData.paymentType === 'daily') {
          amount = dailyRent;
          paymentType = 'daily';
        } else {
          // For other payment types, divide the total amount with rounding adjustment
          const rentalIndex = selectedRentals.indexOf(rentalId);
          const baseAmount = bulkPaymentData.amount / selectedRentals.length;
          const roundedBaseAmount = Math.round(baseAmount * 100) / 100;
          
          // Calculate total rounding error
          const totalRoundedAmount = roundedBaseAmount * selectedRentals.length;
          const roundingError = Math.round((bulkPaymentData.amount - totalRoundedAmount) * 100) / 100;
          
          // Apply rounding adjustment to the last stall
          amount = rentalIndex === selectedRentals.length - 1 ? 
            Math.round((roundedBaseAmount + roundingError) * 100) / 100 : 
            roundedBaseAmount;
          
          // Determine payment type based on amount
          // Use tolerance for floating point comparison
          const tolerance = 0.01;
          
          if (Math.abs(amount - dailyRent) <= tolerance) {
            paymentType = 'daily';
          } else if (amount > missedAmount + (rental.paid_today ? 0 : dailyRent) + dailyRent + tolerance) {
            paymentType = 'advance';
          } else if (amount >= missedAmount + (rental.paid_today ? 0 : dailyRent) - tolerance) {
            paymentType = 'fully paid';
          } else {
            paymentType = 'partial';
          }
        }
      }
    } else {
      // Use form values when not in bulk mode
      amount = parseFloat(paymentForm.getFieldValue([`amount_${rentalId}`]) || 0);
      paymentType = paymentForm.getFieldValue([`payment_type_${rentalId}`]) || (isMonthly ? 'monthly' : 'daily');
    }

    // Calculate remaining balance from missed days * daily rent if no remaining_balance data
    const remainingBalance = rental.remaining_balance !== null && rental.remaining_balance !== undefined
      ? parseFloat(rental.remaining_balance)
      : (parseFloat(rental.missed_days || 0) * parseFloat(rental.daily_rent || 0));

    const dailyRent = parseFloat(rental.daily_rent || 0);

    let missedDaysCovered = 0;
    let advanceDays = 0;
    let newRemainingBalance = remainingBalance;
    let monthlyStatus = '';

    if (amount > 0) {
      if (isMonthly) {
        // Monthly stall logic
        if (paymentType === 'monthly') {
          monthlyStatus = 'Monthly payment processed';
          newRemainingBalance = 0;
        } else if (paymentType === 'partial') {
          monthlyStatus = `Partial monthly payment: ${fmtMoney(amount)} of ${fmtMoney(monthlyRent)}`;
          newRemainingBalance = Math.max(0, monthlyRent - amount);
        } else if (paymentType === 'advance') {
          const extraMonths = Math.floor((amount - monthlyRent) / monthlyRent);
          advanceDays = extraMonths * 30; // Approximate days for display
          monthlyStatus = `Monthly payment + ${extraMonths} month(s) advance`;
          newRemainingBalance = 0;
        }
        missedDaysCovered = 'N/A (Monthly)';
      } else {
        // Daily stall logic (existing logic)
        if (paymentType === 'daily') {
          // Daily payment: only pays for today, doesn't cover missed days
          missedDaysCovered = 0;
          newRemainingBalance = remainingBalance; // No change to missed days balance
        } else if (paymentType === 'partial') {
          missedDaysCovered = Math.floor(amount / dailyRent);
          newRemainingBalance = Math.max(0, remainingBalance - amount);
        } else if (paymentType === 'fully paid') {
          // Fully paid: covers all missed days
          missedDaysCovered = Math.ceil(remainingBalance / dailyRent);
          newRemainingBalance = 0;
        } else if (paymentType === 'advance') {
          const missedDays = Math.ceil(remainingBalance / dailyRent);
          // Match backend calculation: use effectiveRemaining (same as remainingBalance) + todayDue
          const todayDue = dailyRent; // Backend adds today's due if not paid today
          const totalRequired = remainingBalance + todayDue;
          const extraAmount = amount - totalRequired;
          advanceDays = Math.max(0, Math.floor(extraAmount / dailyRent));
          // Show total days covered: missed days + advance days
          missedDaysCovered = missedDays + advanceDays;
          newRemainingBalance = 0;
        }
      }
    }

    // Determine if today's due is paid based on payment type
    let paidTodayStatus = rental.paid_today || false;
    if (paymentType === 'daily' || paymentType === 'fully paid' || paymentType === 'advance' || paymentType === 'monthly') {
      paidTodayStatus = true;
    }

    return {
      totalRemainingBalance: remainingBalance,
      missedDaysCovered: isMonthly ? monthlyStatus : (paymentType === 'daily' ? '0 days (today only)' : `${missedDaysCovered}/${rental.missed_days || 0} days`),
      paidToday: paidTodayStatus,
      amountEntered: amount,
      remainingBalance: newRemainingBalance,
      advanceDays,
      paymentType,
      dailyRent,
      monthlyRent: isMonthly ? monthlyRent : null,
      isMonthly
    };
  };

  const calculateBulkPaymentSummary = () => {
    if (!selectedVendor || selectedRentals.length === 0) return null;

    const selectedRentalsData = selectedVendor.rentals.filter(r => selectedRentals.includes(r.rental_id));
    
    let totalDailyRent = 0;
    let totalMissedAmount = 0;
    let totalAmount = 0;
    const paymentTypeBreakdown = {};

    selectedRentalsData.forEach(rental => {
      const dailyRent = parseFloat(rental.daily_rent || 0);
      const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
      
      totalDailyRent += dailyRent;
      totalMissedAmount += missedAmount;

      // Always read from form fields to get actual current values
      const amount = parseFloat(paymentForm.getFieldValue([`amount_${rental.rental_id}`]) || 0);
      const paymentType = paymentForm.getFieldValue([`payment_type_${rental.rental_id}`]) || 'daily';

      totalAmount += amount;
      paymentTypeBreakdown[paymentType] = (paymentTypeBreakdown[paymentType] || 0) + 1;
    });

    return {
      totalStalls: selectedRentals.length,
      totalDailyRent: Math.round(totalDailyRent * 100) / 100,
      totalMissedAmount: Math.round(totalMissedAmount * 100) / 100,
      totalAmount: Math.round(totalAmount * 100) / 100,
      paymentTypeBreakdown,
      savings: 0 // Calculate savings differently if needed
    };
  };

  const handleBulkPaymentMode = (enabled) => {
    // Prevent enabling bulk mode if less than 2 stalls are selected
    if (enabled && selectedRentals.length <= 1) {
      return;
    }
    
    setBulkPaymentMode(enabled);
    if (enabled && selectedRentals.length > 1) {
      // Auto-calculate amounts for bulk mode
      const summary = calculateBulkPaymentSummary();
      if (summary) {
        const totalAmount = Math.round((summary.totalMissedAmount + summary.totalDailyRent) * 100) / 100;
        setBulkPaymentData(prev => ({
          ...prev,
          amount: totalAmount
        }));
      }
    }
  };

  // Auto-disable bulk mode when selected rentals changes to 1 or less
  useEffect(() => {
    if (selectedRentals.length <= 1 && bulkPaymentMode) {
      setBulkPaymentMode(false);
    }
  }, [selectedRentals.length, bulkPaymentMode]);

  // Auto-divide when bulk payment amount changes
  useEffect(() => {
    if (bulkPaymentMode && bulkPaymentData.amount > 0 && selectedRentals.length > 1) {
      // Check if entered amount equals total daily rent
      const summary = calculateBulkPaymentSummary();
      const isTotalDailyRent = summary && Math.abs(bulkPaymentData.amount - summary.totalDailyRent) <= 0.01;
      
      if (isTotalDailyRent) {
        // Update bulk payment data to reflect daily payment type
        setBulkPaymentData(prev => ({ ...prev, paymentType: 'daily' }));
        
        selectedRentals.forEach(rentalId => {
          const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
          if (!rental) return;
          
          const dailyRent = parseFloat(rental.daily_rent || 0);
          
          paymentForm.setFieldsValue({
            [`amount_${rentalId}`]: dailyRent,
            [`payment_type_${rentalId}`]: 'daily'
          });
        });
      } else {
        // Divide the amount among all selected stalls with rounding adjustment
        const baseAmount = bulkPaymentData.amount / selectedRentals.length;
        const roundedBaseAmount = Math.round(baseAmount * 100) / 100;
        
        // Calculate total rounding error
        const totalRoundedAmount = roundedBaseAmount * selectedRentals.length;
        const roundingError = Math.round((bulkPaymentData.amount - totalRoundedAmount) * 100) / 100;
        
        // Determine the most common payment type to update bulk payment data
        const paymentTypeCounts = {};
        
        selectedRentals.forEach((rentalId, index) => {
          // Determine payment type based on actual amount for this stall
          const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
          if (!rental) return;
          
          const dailyRent = parseFloat(rental.daily_rent || 0);
          const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
          
          // Calculate actual amount for this stall (with rounding adjustment for last stall)
          const actualAmount = index === selectedRentals.length - 1 ? 
            Math.round((roundedBaseAmount + roundingError) * 100) / 100 : 
            roundedBaseAmount;
          
          // Auto-determine payment type based on actual amount
          let paymentType = 'partial';
          // Use tolerance for floating point comparison
          const tolerance = 0.01;
          
          if (Math.abs(actualAmount - dailyRent) <= tolerance) {
            paymentType = 'daily';
          } else if (actualAmount > missedAmount + (rental.paid_today ? 0 : dailyRent) + dailyRent + tolerance) {
            paymentType = 'advance';
          } else if (actualAmount >= missedAmount + (rental.paid_today ? 0 : dailyRent) - tolerance) {
            paymentType = 'fully paid';
          }

          paymentTypeCounts[paymentType] = (paymentTypeCounts[paymentType] || 0) + 1;

          paymentForm.setFieldsValue({
            [`amount_${rentalId}`]: actualAmount,
            [`payment_type_${rentalId}`]: paymentType
          });
        });
        
        // Update bulk payment data to the most common payment type
        const mostCommonPaymentType = Object.keys(paymentTypeCounts).reduce((a, b) => 
          paymentTypeCounts[a] > paymentTypeCounts[b] ? a : b
        );
        setBulkPaymentData(prev => ({ ...prev, paymentType: mostCommonPaymentType }));
      }
      
      // Force re-render of stall inputs
      setStallRenderKey(prev => prev + 1);
    }
  }, [bulkPaymentData.amount, bulkPaymentData.paymentType, bulkPaymentMode, selectedRentals.length, selectedVendor?.rentals]);

  const applyBulkPaymentToAll = () => {
    // Don't apply bulk payment if bulk mode is enabled (useEffect handles it)
    if (bulkPaymentMode) return;
    
    selectedRentals.forEach(rentalId => {
      const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
      if (!rental) return;

      let amount = 0;
      const dailyRent = parseFloat(rental.daily_rent || 0);
      const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);

      switch (bulkPaymentData.paymentType) {
        case 'daily':
          amount = dailyRent;
          break;
        case 'fully paid':
          amount = missedAmount + (rental.paid_today ? 0 : dailyRent);
          break;
        case 'advance':
          amount = missedAmount + dailyRent + (bulkPaymentData.customAmount ? bulkPaymentData.amount - (missedAmount + dailyRent) : dailyRent);
          break;
        case 'partial':
          amount = bulkPaymentData.customAmount ? bulkPaymentData.amount : dailyRent;
          break;
        default:
          amount = dailyRent;
      }

      // Round the amount to 2 decimal places to avoid floating-point precision issues
      amount = Math.round(amount * 100) / 100;

      paymentForm.setFieldsValue({
        [`payment_type_${rentalId}`]: bulkPaymentData.paymentType,
        [`amount_${rentalId}`]: amount
      });

      setPaymentBreakdownTrigger(prev => ({
        ...prev,
        [rentalId]: Date.now()
      }));
    });
  };




  const handleBulkPaymentSubmit = async (values) => {
    // Validate OR number
    if (!orNumber.trim()) {
      message.error('OR Number is required');
      return;
    }

    // Check if any selected rentals are already paid with advance
    const alreadyPaidRentals = selectedRentals.map(rentalId => {
      const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
      return rental && isStallAlreadyPaidWithAdvance(rental) ? rental : null;
    }).filter(Boolean);

    if (alreadyPaidRentals.length > 0) {
      const stallNames = alreadyPaidRentals.map(r => `${r.section_name} - ${r.stall_number}`).join(', ');
      message.error(`Cannot process payment for following stall(s): ${stallNames}. These stalls are already paid today, have no remaining missed amount, and have active advance payments.`);
      return;
    }

    // Prepare payment data for confirmation
    setProcessingPayment(true);
    try {
      // Calculate advance days for each rental
      const advanceDaysData = selectedRentals.map(rentalId => {
        const breakdown = calculatePaymentBreakdown(rentalId);
        return breakdown ? breakdown.advanceDays : 0;
      });

      // Collect amounts and payment types based on mode
      let amounts, paymentTypes;
      
      if (bulkPaymentMode) {
        // In bulk mode, calculate amounts based on bulk payment data
        if (bulkPaymentData.paymentType === 'daily') {
          // For daily payments, use individual stall's daily rent
          amounts = selectedRentals.map(rentalId => {
            const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
            if (!rental) return 0;
            const dailyRent = parseFloat(rental.daily_rent || 0);
            return Math.round(dailyRent * 100) / 100;
          });
        } else {
          // For other payment types, divide the total amount with rounding adjustment
          const baseAmount = bulkPaymentData.amount / selectedRentals.length;
          const roundedBaseAmount = Math.round(baseAmount * 100) / 100;
          
          // Calculate total rounding error
          const totalRoundedAmount = roundedBaseAmount * selectedRentals.length;
          const roundingError = Math.round((bulkPaymentData.amount - totalRoundedAmount) * 100) / 100;
          
          amounts = selectedRentals.map((rentalId, index) => {
            // Add the rounding error to the last stall
            if (index === selectedRentals.length - 1) {
              return Math.round((roundedBaseAmount + roundingError) * 100) / 100;
            }
            return roundedBaseAmount;
          });
        }
        
        // Determine payment types based on calculated amounts
        paymentTypes = selectedRentals.map((rentalId, index) => {
          const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
          if (!rental) return 'daily';
          
          const dailyRent = parseFloat(rental.daily_rent || 0);
          const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
          
          // If bulk payment type is daily, return daily
          if (bulkPaymentData.paymentType === 'daily') {
            return 'daily';
          } else {
            // For other payment types, determine based on actual calculated amount
            const amount = amounts[index];
            
            // Use tolerance for floating point comparison
            const tolerance = 0.01;
            
            if (Math.abs(amount - dailyRent) <= tolerance) {
              return 'daily';
            } else if (amount > missedAmount + (rental.paid_today ? 0 : dailyRent) + dailyRent + tolerance) {
              return 'advance';
            } else if (amount >= missedAmount + (rental.paid_today ? 0 : dailyRent) - tolerance) {
              return 'fully paid';
            } else {
              return 'partial';
            }
          }
        });
      } else {
        // In individual mode, get from form values
        amounts = selectedRentals.map(id => {
          const amount = values[`amount_${id}`];
          return amount !== undefined && amount !== null ? Math.round(parseFloat(amount) * 100) / 100 : 0;
        });
        paymentTypes = selectedRentals.map(id => values[`payment_type_${id}`] || 'daily');
      }

      const electricityAmounts = selectedRentals.map(id => {
        const amount = values[`electricity_amount_${id}`];
        return amount !== undefined && amount !== null
          ? Math.round(parseFloat(amount) * 100) / 100
          : 0;
      });

      if (amounts.some((amount, index) => amount + electricityAmounts[index] < 1)) {
        message.error('Enter at least ₱1 in rent or electricity for each selected stall.');
        return;
      }

      const paymentData = {
        rental_ids: selectedRentals,
        amounts: amounts,
        electricity_amounts: electricityAmounts,
        payment_types: paymentTypes,
        advance_days: advanceDaysData,
        or_number: orNumber.trim(),
        payment_date: paymentDate.format('YYYY-MM-DD'), // Add payment date
      };

      // Set pending payment data and show confirmation modal
      setPendingPaymentData(paymentData);
      setConfirmationModal(true);
    } catch (error) {
      console.error('Payment preparation error:', error);
      message.error('Failed to prepare payment data');
    } finally {
      setProcessingPayment(false);
    }
  };

  const confirmPayment = async () => {
    if (!pendingPaymentData) return;
    
    setProcessingPayment(true);
    try {
      const endpoint = useDeposit && selectedPaymentForDeposit 
        ? `/vendor-payments/consume-deposit/${selectedVendor.id}`
        : `/vendor-payments/bulk/${selectedVendor.id}`;
      
      const payload = useDeposit && selectedPaymentForDeposit
        ? {
            ...pendingPaymentData,
            payment_id: selectedPaymentForDeposit.id,
            consume_deposit: true
          }
        : pendingPaymentData;

      await api.post(endpoint, payload);
      message.success(useDeposit ? 'Deposit consumed successfully' : 'Bulk payment processed successfully');
      setConfirmationModal(false);
      setBulkPaymentModal(false);
      setOrNumber('');
      setPaymentDate(dayjs());
      setUseDeposit(false);
      setSelectedPaymentForDeposit(null);
      fetchVendors({ showLoading: false });
    } catch (error) {
      console.error('Payment error:', error);
      message.error(error.response?.data?.message || 'Failed to process payment');
    } finally {
      setProcessingPayment(false);
      setPendingPaymentData(null);
    }
  };

  const handleDepositConsumption = async (vendor) => {
    const requestId = depositMonthlyBreakdownRequestId.current + 1;
    const cachedMonthlyBreakdown = vendorAnalysisBalances[vendor.id];
    depositMonthlyBreakdownRequestId.current = requestId;
    setSelectedVendor(vendor);
    setDepositConsumptionModal(true);
    setSelectedMonthsForDeposit([]);
    setSelectedPaymentForDeposit(null);
    setSelectedRentals([]);
    setUseDeposit(true);
    setCustomDepositAmount('');
    setDepositAmountMode('full');
    setDepositMonthlyBreakdown([]);
    setDepositMonthlyBreakdownError('');
    setDepositMonthlyBreakdownLoading(true);

    if (Array.isArray(cachedMonthlyBreakdown)) {
      setDepositMonthlyBreakdown(cachedMonthlyBreakdown);
      setDepositMonthlyBreakdownLoading(false);
      return;
    }

    try {
      const response = await api.get(`/vendor-analysis/vendor/${vendor.id}`, {
        params: { year: dayjs().year(), include_payment_details: false },
      });
      if (requestId !== depositMonthlyBreakdownRequestId.current) return;
      if (!Array.isArray(response.data?.monthly_breakdown)) {
        throw new Error('The vendor analysis response did not include monthly deposit balances.');
      }
      setDepositMonthlyBreakdown(response.data.monthly_breakdown);
      setVendorAnalysisBalances(previous => ({
        ...previous,
        [vendor.id]: response.data.monthly_breakdown,
      }));
      setVendorAnalysisErrors(previous => {
        const next = { ...previous };
        delete next[vendor.id];
        return next;
      });
    } catch (error) {
      if (requestId !== depositMonthlyBreakdownRequestId.current) return;
      const errorMessage = error.response?.data?.message
        || error.message
        || 'Failed to load monthly deposit balances';
      setDepositMonthlyBreakdownError(errorMessage);
      setVendorAnalysisErrors(previous => ({ ...previous, [vendor.id]: error }));
      message.error(errorMessage);
    } finally {
      if (requestId === depositMonthlyBreakdownRequestId.current) {
        setDepositMonthlyBreakdownLoading(false);
      }
    }
  };

  const loadDepositConsumptionReport = async (page = 1, pageSize = 25) => {
    setDepositReportLoading(true);
    try {
      const response = await api.get('/vendor-payments/deposit-consumptions', {
        params: { page, per_page: pageSize },
      });
      setDepositReportRows(response.data?.data || []);
      setDepositReportPagination({
        current: response.data?.current_page || page,
        pageSize: response.data?.per_page || pageSize,
        total: response.data?.total || 0,
      });
    } catch (error) {
      message.error(error.response?.data?.message || 'Failed to load deposit consumption report.');
    } finally {
      setDepositReportLoading(false);
    }
  };

  const showDepositConsumptionReport = () => {
    setDepositReportVisible(true);
    loadDepositConsumptionReport();
  };

  const selectedDepositValues = selectedDepositConsumption?.new_values || {};
  const selectedDepositSourceMonths = Array.isArray(selectedDepositValues.source_months)
    ? selectedDepositValues.source_months
    : [];
  const selectedDepositAppliedTo = Array.isArray(selectedDepositValues.applied_to)
    ? selectedDepositValues.applied_to
    : [];
  const selectedDepositAppliedGroups = getDepositConsumptionAppliedGroups(selectedDepositConsumption);

  const getTotalDepositAmount = (vendor) => {
    const monthlyBalances = vendorAnalysisBalances[vendor?.id] || [];
    return monthlyBalances.reduce((sum, month) => (
      sum + (Number(month.deposit) || 0)
    ), 0);
  };

  const getAnalysisTotalDepositAmount = () => {
    const monthlyBalances = depositMonthlyBreakdown;
    return monthlyBalances.reduce((sum, month) => {
      return sum + (Number(month.deposit) || 0);
    }, 0);
  };

  const getAvailableMonthsForDeposit = () => {
    const monthsWithDeposits = [];
    depositMonthlyBreakdown.forEach((monthBalance, monthIndex) => {
      const deposit = Number(monthBalance.deposit) || 0;
      if (deposit > 0) {
        monthsWithDeposits.push({
          monthIndex: monthIndex,
          month: monthBalance.month,
          totalDeposit: deposit,
          monthlyRate: Number(monthBalance.monthly_rate) || 0,
          totalPayments: Number(monthBalance.payment) || 0,
        });
      }
    });
    
    return monthsWithDeposits;
  };

  const selectedDepositSourceAmountCents = selectedMonthsForDeposit.reduce(
    (total, month) => total + Math.round(month.totalDeposit * 100),
    0
  );

  const getDepositAmountToConsume = () => {
    if (selectedMonthsForDeposit.length === 0) return 0;
    return depositAmountMode === 'custom'
      ? Number(customDepositAmount)
      : selectedDepositSourceAmountCents / 100;
  };

  const depositAmountCents = Math.round(getDepositAmountToConsume() * 100);
  const availableDepositCents = selectedDepositSourceAmountCents;
  const isDepositAmountValid = Number.isFinite(depositAmountCents)
    && depositAmountCents > 0
    && depositAmountCents <= availableDepositCents;

  // Memoized calculations for better performance
  const filteredVendors = useMemo(() => {
    if (!searchText) return vendors;

    return vendors.filter(vendor => {
      const name = (vendor.name || '').toLowerCase();
      const contactNumber = (vendor.contact_number || '').toLowerCase();
      const searchLower = searchText.toLowerCase();

      return name.includes(searchLower) ||
        contactNumber.includes(searchLower);
    });
  }, [vendors, searchText]);

  useEffect(() => {
    const firstItemIndex = (vendorTablePagination.current - 1) * vendorTablePagination.pageSize;
    const currentPageVendors = vendorTableVisibleIds
      ? vendorTableVisibleIds
        .map(vendorId => filteredVendors.find(vendor => vendor.id === vendorId))
        .filter(Boolean)
      : filteredVendors.slice(firstItemIndex, firstItemIndex + vendorTablePagination.pageSize);
    const vendorsToLoad = currentPageVendors.filter(vendor => (
      !Array.isArray(vendorAnalysisBalances[vendor.id])
      && !vendorAnalysisErrors[vendor.id]
    ));

    if (vendorsToLoad.length === 0) return undefined;

    let active = true;
    const loadVendorAnalysisBalances = async () => {
      const results = await Promise.all(vendorsToLoad.map(async (vendor) => {
        try {
          const response = await api.get(`/vendor-analysis/vendor/${vendor.id}`, {
            params: { year: dayjs().year(), include_payment_details: false },
          });
          if (!Array.isArray(response.data?.monthly_breakdown)) {
            throw new Error('Vendor Analysis did not return monthly deposit balances.');
          }
          return { vendorId: vendor.id, monthlyBreakdown: response.data.monthly_breakdown };
        } catch (error) {
          return { vendorId: vendor.id, error };
        }
      }));

      if (!active) return;

      const balances = {};
      const errors = {};
      results.forEach((result) => {
        if (result.error) {
          errors[result.vendorId] = result.error;
          console.error(`Failed to load Vendor Analysis deposits for vendor ${result.vendorId}:`, result.error);
        } else {
          balances[result.vendorId] = result.monthlyBreakdown;
        }
      });

      if (Object.keys(balances).length > 0) {
        setVendorAnalysisBalances(previous => ({ ...previous, ...balances }));
      }
      if (Object.keys(errors).length > 0) {
        setVendorAnalysisErrors(previous => ({ ...previous, ...errors }));
        message.error(`Failed to load Vendor Analysis deposits for ${Object.keys(errors).length} vendor(s).`);
      }
    };

    const timeoutId = setTimeout(loadVendorAnalysisBalances, 200);
    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [
    filteredVendors,
    vendorTablePagination.current,
    vendorTablePagination.pageSize,
    vendorTableVisibleIds,
    vendorAnalysisBalances,
    vendorAnalysisErrors,
  ]);

  const stats = useMemo(() => {
    const totalVendors = vendors.length;
    const currentMonth = new Date().getMonth();
    
    // Calculate current month total balance
    const currentMonthBalance = vendors.reduce((sum, vendor) => {
      const monthlyBalances = vendor.monthly_balances || [];
      return sum + (monthlyBalances[currentMonth]?.balance || 0);
    }, 0);
    
    // Calculate year-to-date total balance
    const ytdBalance = vendors.reduce((sum, vendor) => {
      const monthlyBalances = vendor.monthly_balances || [];
      return sum + monthlyBalances
        .slice(0, currentMonth + 1)
        .reduce((monthSum, month) => monthSum + (month.balance || 0), 0);
    }, 0);
    
    const vendorsWithCurrentMonthBalance = vendors.filter(vendor => {
      const monthlyBalances = vendor.monthly_balances || [];
      return (monthlyBalances[currentMonth]?.balance || 0) > 0;
    }).length;

    return { 
      totalVendors, 
      currentMonthBalance, 
      ytdBalance, 
      vendorsWithCurrentMonthBalance 
    };
  }, [vendors]);

  const getPaymentTypeColor = (type) => {
    const colors = {
      'daily': 'blue',
      'partial': 'orange',
      'fully paid': 'green',
      'advance': 'purple',
      'monthly': 'cyan',
    };
    return colors[type] || 'default';
  };

  const getStatusColor = (status) => {
    const colors = {
      'occupied': 'red',
      'temp_closed': 'orange',
      'partial': 'cyan',
      'fully paid': 'green',
    };
    return colors[status] || 'default';
  };

  const fmtMoney = (amount) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(amount || 0);
  };

  const fmtDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const vendorColumns = [
    {
      title: 'Vendor Name',
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <div className="vendor-name-cell">
          <div className="vendor-avatar">
            {text?.charAt(0)?.toUpperCase() || 'V'}
          </div>
          <div className="vendor-info">
            <div className="vendor-name">{text || 'N/A'}</div>
            <div className="vendor-contact">{record.contact_number}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Section & Stalls',
      key: 'stalls',
      render: (_, record) => {
        // Ensure rentals is an array
        const rentals = Array.isArray(record.rentals) ? record.rentals : [];
        const seenRentalKeys = new Set();
        const uniqueRentals = rentals.filter((rental) => {
          const rentalKey = JSON.stringify([
            String(rental.section_name ?? '').trim().toLowerCase(),
            String(rental.stall_number ?? '').trim().toLowerCase(),
          ]);

          if (seenRentalKeys.has(rentalKey)) return false;
          seenRentalKeys.add(rentalKey);
          return true;
        });

        return (
          <div>
            {uniqueRentals.map((rental, index) => (
              <Space key={index} size={4} wrap>
                <Tag className="stall-tag">
                  {rental.section_name} - {rental.stall_number}
                  {rental.is_unoccupied ? ' (Removed)' : ''}
                </Tag>
              </Space>
            ))}
          </div>
        );
      },
    },
    {
      title: (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CalendarOutlined style={{ color: '#52c41a' }} />
          <span>Active Stalls</span>
        </div>
      ),
      dataIndex: 'total_stalls',
      key: 'total_stalls',
      render: (count) => (
        <div style={{ textAlign: 'center' }}>
          <Badge
            count={count}
            showZero
            style={{
              backgroundColor: '#52c41a',
              fontSize: '12px',
              fontWeight: '600'
            }}
          />
        </div>
      ),
      sorter: (a, b) => a.total_stalls - b.total_stalls,
    },
    {
      title: (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ExclamationCircleOutlined style={{ color: '#c58a2a' }} />
          <span>Balance Due</span>
        </div>
      ),
      dataIndex: 'total_monthly_balance',
      key: 'total_monthly_balance',
      render: (_, record) => {
        // Calculate current month balance (up to current date)
        const currentMonth = new Date().getMonth();
        const monthlyBalances = record.monthly_balances || [];
        const currentMonthBalance = monthlyBalances[currentMonth]?.balance || 0;
        
        // Also calculate total balance for all months up to current month
        const totalBalanceUpToCurrentMonth = monthlyBalances
          .slice(0, currentMonth + 1)
          .reduce((sum, month) => sum + (month.balance || 0), 0);

        return (
          <div>
            <Text strong className={currentMonthBalance > 0 ? 'balance-value-due' : 'balance-value-clear'}>
              Due this month: {fmtMoney(currentMonthBalance)}
            </Text>
            <br />
            <Text type="secondary" className="balance-period-note">
              Year-to-date due: {fmtMoney(totalBalanceUpToCurrentMonth)}
            </Text>
          </div>
        );
      },
      sorter: (a, b) => {
        const currentMonth = new Date().getMonth();
        const balanceA = a.monthly_balances?.[currentMonth]?.balance || 0;
        const balanceB = b.monthly_balances?.[currentMonth]?.balance || 0;
        return balanceA - balanceB;
      },
    },
    {
      title: (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MoneyCollectOutlined style={{ color: '#52c41a' }} />
          <span>Available Deposit</span>
        </div>
      ),
      dataIndex: 'total_deposit',
      key: 'total_deposit',
      render: (_, record) => {
        const hasAnalysisBalances = Array.isArray(vendorAnalysisBalances[record.id]);
        const totalDeposit = hasAnalysisBalances ? getTotalDepositAmount(record) : null;

        return (
          <div>
            {hasAnalysisBalances ? (
              <Text strong style={{ color: totalDeposit > 0 ? '#52c41a' : '#8c8c8c' }}>
                {fmtMoney(totalDeposit)}
              </Text>
            ) : (
              <Text type={vendorAnalysisErrors[record.id] ? 'danger' : 'secondary'}>
                {vendorAnalysisErrors[record.id] ? 'Unavailable' : 'Loading...'}
              </Text>
            )}
            {totalDeposit > 0 && (
              <div>
                <Text type="secondary" style={{ fontSize: '11px' }}>
                  Available for consumption
                </Text>
              </div>
            )}
          </div>
        );
      },
      sorter: (a, b) => {
        return getTotalDepositAmount(a) - getTotalDepositAmount(b);
      },
    },
    {
      title: 'Paid Today',
      dataIndex: 'paid_today_count',
      key: 'paid_today_count',
      render: (count, record) => {
        return (
          <div>
            <Tag color={count > 0 ? 'green' : 'default'} className="paid-today-tag">
              {count} of {record.total_stalls} paid
            </Tag>
            {count > 0 && <CheckCircleOutlined style={{ color: '#52c41a', marginLeft: '4px' }} />}
          </div>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, record) => {
        const removedRentals = (record.rentals || []).filter(rental => rental.is_unoccupied);
        const hasActiveRentals = (record.rentals || []).some(rental => !rental.is_unoccupied);
        const isRemovedVendor = record.status && record.status !== 'active';
        const showRemovedBalanceAction = removedRentals.length > 0 || isRemovedVendor;
        const rentalsWithBalance = removedRentals.filter(rental => Number(rental.remaining_balance) > 0);

        if (showRemovedBalanceAction && !hasActiveRentals) {
          return (
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
              <Tooltip title={rentalsWithBalance.length > 0 ? 'Choose a removed section and stall to pay' : 'No removed rental balance is available to pay'}>
                <Button
                  className="removed-balance-button"
                  size="small"
                  type="primary"
                  icon={<DollarOutlined />}
                  disabled={rentalsWithBalance.length === 0}
                  aria-label={`Pay removed rental balance for ${record.name || 'vendor'}`}
                  onClick={() => openUnoccupiedPayment(record)}
                >
                  Pay Balance
                </Button>
              </Tooltip>
            </div>
          );
        }

        const hasAnyBalance = record.monthly_balances?.some(month => month.balance > 0) || false;

        return (
          <Space>
            <Tooltip title="Add multiple payments for a selected stall">
              <Button
                className="action-button black"
                icon={<MoneyCollectOutlined />}
                size="small"
                aria-label={`Add multiple payments for ${record.name || 'vendor'}`}
                onClick={() => openMultiplePaymentForm(record)}
              />
            </Tooltip>
            {showRemovedBalanceAction && (
              <Tooltip title={rentalsWithBalance.length > 0 ? 'Choose a removed section and stall to pay' : 'No removed rental balance is available to pay'}>
                <Button
                  className="removed-balance-button compact"
                  size="small"
                  type="primary"
                  icon={<DollarOutlined />}
                  disabled={rentalsWithBalance.length === 0}
                  aria-label={`Pay removed rental balance for ${record.name || 'vendor'}`}
                  onClick={() => openUnoccupiedPayment(record)}
                />
              </Tooltip>
            )}
            <Tooltip title="Pay Selected Months">
              <Button
                className="action-button black"
                icon={<CalendarTwoTone />}
                size="small"
                onClick={() => handlePaySelectedMonths(record)}
                disabled={!hasAnyBalance}
                type={hasAnyBalance ? "primary" : "default"}
              />
            </Tooltip>
            <Tooltip title="Pay a past-year balance and record the collection today">
              <Button
                className="action-button black"
                icon={<ClockCircleOutlined />}
                size="small"
                aria-label={`Pay past-year balance for ${record.name || 'vendor'}`}
                onClick={() => openPastYearPayment(record)}
              />
            </Tooltip>
            <Tooltip title="View Monthly Breakdown">
              <Button
                className="action-button black"
                icon={<CalendarOutlined />}
                size="small"
                onClick={() => handleMonthlyBreakdown(record)}
              />
            </Tooltip>
            <Tooltip title="Pay Now">
              <Button
                className="action-button black"
                icon={<BankOutlined />}
                size="small"
                onClick={() => handleBulkPayment(record)}
                disabled={record.paid_today_count === record.total_stalls}
              />
            </Tooltip>
            <Tooltip title="Consume Deposit">
              <Button
                className="action-button black"
                icon={<MoneyCollectOutlined />}
                size="small"
                onClick={() => handleDepositConsumption(record)}
                disabled={
                  !Array.isArray(vendorAnalysisBalances[record.id])
                  || getTotalDepositAmount(record) <= 0
                }
                type={getTotalDepositAmount(record) > 0 ? "primary" : "default"}
                style={{
                  backgroundColor: getTotalDepositAmount(record) > 0 ? '#52c41a' : undefined,
                  borderColor: getTotalDepositAmount(record) > 0 ? '#52c41a' : undefined
                }}
              />
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  const paymentStallOptions = multiplePaymentVendor?.rentals || [];
  const availablePaymentRentals = paymentStallOptions.filter(
    rental => !rental.is_unoccupied && !isStallAlreadyPaidWithAdvance(rental)
  );
  const selectedPaymentRentals = paymentStallOptions.filter(
    rental => multiplePaymentRentalIds.includes(rental.rental_id)
  );
  const multiplePaymentsTotal = multiplePaymentRows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0) + (Number(row.electricity_amount) || 0),
    0
  );
  const multiplePaymentsRentTotal = multiplePaymentRows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0
  );
  const multiplePaymentsElectricityTotal = multiplePaymentRows.reduce(
    (sum, row) => sum + (Number(row.electricity_amount) || 0),
    0
  );

  if (initialLoading) {
    return <LoadingOverlay message="Loading vendor payment data..." />;
  }

  return (
    <div className="vendor-payment-management">
      {/* Header */}
      <div className="vendor-header">
        <div className="header-title">
          <BankOutlined className="title-icon" />
          <div>
            <Text className="vendor-header-eyebrow">Finance workspace</Text>
            <Title level={1} style={{ margin: 0 }}>
              Vendor Payment Management
            </Title>
            <Text className="vendor-header-subtitle">
              Review balances, payments, and available deposits for {new Date().getFullYear()}
            </Text>
          </div>
        </div>
        <div className="vendor-header-actions">
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchVendors}
            loading={loading}
            className="header-refresh-button"
            aria-label="Refresh vendor payment data"
          >
            Refresh 
          </Button>
        </div>
      </div>

      {/* Statistics Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-icon purple">
            <UserOutlined />
          </div>
          <div className="stat-card-value">{stats.totalVendors}</div>
          <div className="stat-card-label">Total Vendors</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon blue">
            <CalendarTwoTone />
          </div>
          <div className="stat-card-value">{fmtMoney(stats.currentMonthBalance)}</div>
          <div className="stat-card-label">Current Month Balance</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon green">
            <CalendarOutlined />
          </div>
          <div className="stat-card-value">{fmtMoney(stats.ytdBalance)}</div>
          <div className="stat-card-label">Year-to-Date Balance</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon orange">
            <ExclamationCircleOutlined />
          </div>
          <div className="stat-card-value">{stats.vendorsWithCurrentMonthBalance}</div>
          <div className="stat-card-label">Vendors with Balance</div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="vendor-table-card">
        <div className="vendor-table-header">
          <div className="vendor-table-heading">
            <div className="vendor-table-title-icon">
              <BankOutlined />
            </div>
            <div className="vendor-table-heading-copy">
              <div className="vendor-table-title">Vendor Payment </div>
              <Text className="vendor-table-description">
                Stall assignments, balances, and available deposits
              </Text>
            </div>
          </div>
          <div className="vendor-search-container">
            <Button icon={<EyeOutlined />} onClick={showDepositConsumptionReport}>
              Consumption Report
            </Button>
            <Input
              className="vendor-search-input"
              placeholder="Search vendor name or contact number..."
              prefix={<SearchOutlined style={{ color: '#1890ff' }} />}
              aria-label="Search vendor name or contact number"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setVendorTablePagination(previous => ({ ...previous, current: 1 }));
                setVendorTableVisibleIds(null);
              }}
              allowClear={true}
            />
          </div>
        </div>
        <Table
          className="vendor-table"
          columns={vendorColumns}
          dataSource={filteredVendors}
          loading={loading}
          rowKey="id"
          locale={{
            emptyText: searchText ? 'No vendors match your search.' : 'No vendor payment accounts found.'
          }}
          pagination={{
            ...vendorTablePagination,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `Total ${total} vendors${searchText ? ` (filtered from ${vendors.length})` : ''}`
          }}
          onChange={(pagination, filters, sorter, extra) => {
            const current = pagination.current || 1;
            const pageSize = pagination.pageSize || 10;
            const sortedVendors = extra.currentDataSource || filteredVendors;
            const firstItemIndex = (current - 1) * pageSize;
            setVendorTablePagination({ current, pageSize });
            setVendorTableVisibleIds(
              sortedVendors
                .slice(firstItemIndex, firstItemIndex + pageSize)
                .map(vendor => vendor.id)
            );
          }}
          scroll={{ x: 1200 }}
          rowClassName={(record) =>
            record.total_remaining_balance > 0 ? 'vendor-row-with-balance' : 'vendor-row-no-balance'
          }
        />
      </div>

      <Modal
        title={
          <div className="vendor-modal-title">
            <MoneyCollectOutlined />
            <span>Add Multiple Payments · {multiplePaymentVendor?.name || 'Vendor'}</span>
          </div>
        }
        open={multiplePaymentModalVisible}
        onCancel={closeMultiplePaymentForm}
        onOk={handleReviewMultiplePayments}
        okText="Review Payments"
        okButtonProps={{ disabled: multiplePaymentRentalIds.length === 0 }}
        cancelText="Cancel"
        width={950}
        centered
        closeIcon={<CloseOutlined />}
        className="vendor-modal multiple-payment-modal"
      >
        <div className="multiple-payment-content">
          <Alert
            message="Select stalls, then enter one or more payments. Rent and electricity amounts are recorded separately and split across the selected stalls."
            type="info"
            showIcon
          />

          <div className="multiple-payment-stall-selection">
            <Text strong className="modal-section-heading">Stall</Text>
            <div className="multiple-payment-stall-selection-toolbar">
              <Checkbox
                checked={availablePaymentRentals.length > 0
                  && availablePaymentRentals.every(rental => multiplePaymentRentalIds.includes(rental.rental_id))}
                indeterminate={multiplePaymentRentalIds.some(rentalId =>
                  availablePaymentRentals.some(rental => rental.rental_id === rentalId)
                ) && !availablePaymentRentals.every(rental =>
                  multiplePaymentRentalIds.includes(rental.rental_id)
                )}
                onChange={event => setMultiplePaymentRentalIds(
                  event.target.checked
                    ? availablePaymentRentals.map(rental => rental.rental_id)
                    : []
                )}
                disabled={availablePaymentRentals.length === 0}
              >
                <Text strong>Select All ({multiplePaymentRentalIds.length} selected)</Text>
              </Checkbox>
            </div>
            <div className="multiple-payment-stall-list">
              {paymentStallOptions.map(rental => {
                const hasActiveAdvance = isStallAlreadyPaidWithAdvance(rental);
                const isDisabled = rental.is_unoccupied || hasActiveAdvance;

                return (
                  <div
                    key={rental.rental_id}
                    className={`payment-rental-option${multiplePaymentRentalIds.includes(rental.rental_id) ? ' is-selected' : ''}${isDisabled ? ' is-disabled' : ''}`}
                  >
                    <div className="multiple-payment-stall-option">
                      <Checkbox
                        checked={multiplePaymentRentalIds.includes(rental.rental_id)}
                        onChange={event => {
                          const checked = event.target.checked;
                          setMultiplePaymentRentalIds(ids => (
                            checked
                              ? [...ids, rental.rental_id]
                              : ids.filter(id => id !== rental.rental_id)
                          ));
                        }}
                        disabled={isDisabled}
                        aria-label={`Select ${rental.section_name} stall ${rental.stall_number}`}
                      />
                      <div className="multiple-payment-stall-details">
                        <Text strong>{rental.section_name} - {rental.stall_number}</Text>
                        <div className="multiple-payment-stall-meta">
                          <Tag color={getStatusColor(rental.status)} className="multiple-payment-stall-status">
                            {rental.is_unoccupied ? 'Removed' : rental.status}
                          </Tag>
                          {(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0) > 0 && (
                            <Text type="secondary">
                              Balance: {fmtMoney(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0)}
                            </Text>
                          )}
                          {hasActiveAdvance && <Tag color="green">Already paid</Tag>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {paymentStallOptions.length === 0 && (
                <Alert
                  message="This vendor has no stalls available."
                  type="warning"
                  showIcon
                />
              )}
            </div>
          </div>

          <div className="multiple-payment-rows-header">
            <div>
              <Title level={5} style={{ margin: 0 }}>Payment rows</Title>
              <Text type="secondary">Enter a payment date and receipt number, then add at least ₱1 in rent or electricity for each payment.</Text>
            </div>
            <Button
              icon={<PlusOutlined />}
              onClick={() => setMultiplePaymentRows(rows => [...rows, createMultiplePaymentRow()])}
            >
              Add payment row
            </Button>
          </div>

          <Table
            size="small"
            dataSource={multiplePaymentRows}
            pagination={false}
            rowKey="id"
            scroll={{ x: 860 }}
            locale={{ emptyText: 'Add a row to enter a payment.' }}
            columns={[
              {
                title: 'Payment Date',
                dataIndex: 'payment_date',
                key: 'payment_date',
                width: 180,
                render: (value, row) => (
                  <DatePicker
                    value={value ? dayjs(value) : null}
                    format="MMMM D, YYYY"
                    placeholder="Select payment date"
                    disabledDate={current => (
                      current.isAfter(dayjs(), 'day')
                      || multiplePaymentRows.some(otherRow => (
                        otherRow.id !== row.id
                        && otherRow.payment_date === current.format('YYYY-MM-DD')
                      ))
                    )}
                    onChange={date => updateMultiplePaymentRow(
                      row.id,
                      'payment_date',
                      date ? date.format('YYYY-MM-DD') : ''
                    )}
                    aria-label={`Payment date for row ${multiplePaymentRows.indexOf(row) + 1}`}
                  />
                ),
              },
              {
                title: 'OR Number',
                dataIndex: 'or_number',
                key: 'or_number',
                render: (value, row) => (
                  <Input
                    value={value}
                    maxLength={50}
                    placeholder="Enter OR number"
                    onChange={event => updateMultiplePaymentRow(row.id, 'or_number', event.target.value)}
                    aria-label={`OR number for row ${multiplePaymentRows.indexOf(row) + 1}`}
                  />
                ),
              },
              {
                title: 'Rent Amount',
                dataIndex: 'amount',
                key: 'amount',
                width: 160,
                render: (value, row) => (
                  <InputNumber
                    value={value}
                    min={0}
                    max={99999999.99}
                    precision={2}
                    style={{ width: '100%' }}
                    placeholder="0.00"
                    onChange={amount => updateMultiplePaymentRow(row.id, 'amount', amount)}
                    aria-label={`Rent amount for row ${multiplePaymentRows.indexOf(row) + 1}`}
                  />
                ),
              },
              {
                title: 'Electricity',
                dataIndex: 'electricity_amount',
                key: 'electricity_amount',
                width: 160,
                render: (value, row) => (
                  <InputNumber
                    value={value}
                    min={0}
                    max={99999999.99}
                    precision={2}
                    style={{ width: '100%' }}
                    placeholder="0.00"
                    onChange={amount => updateMultiplePaymentRow(row.id, 'electricity_amount', amount)}
                    aria-label={`Electricity amount for row ${multiplePaymentRows.indexOf(row) + 1}`}
                  />
                ),
              },
              {
                title: '',
                key: 'action',
                width: 60,
                render: (_, row) => (
                  <Button
                    danger
                    type="text"
                    icon={<DeleteOutlined />}
                    aria-label={`Remove payment row ${multiplePaymentRows.indexOf(row) + 1}`}
                    onClick={() => setMultiplePaymentRows(rows => rows.filter(item => item.id !== row.id))}
                  />
                ),
              },
            ]}
          />
          <div className="multiple-payment-total">
            <Text type="secondary">{multiplePaymentRows.length} payment row{multiplePaymentRows.length === 1 ? '' : 's'}</Text>
            <Text>Rent: {fmtMoney(multiplePaymentsRentTotal)}</Text>
            <Text>Electricity: {fmtMoney(multiplePaymentsElectricityTotal)}</Text>
            <Text strong>Total: {fmtMoney(multiplePaymentsTotal)}</Text>
          </div>
        </div>
      </Modal>

      <Modal
        title={
          <div className="vendor-modal-title">
            <CheckCircleOutlined />
            <span>Confirm Multiple Payments · {multiplePaymentVendor?.name || 'Vendor'}</span>
          </div>
        }
        open={multiplePaymentConfirmationVisible}
        onCancel={() => setMultiplePaymentConfirmationVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setMultiplePaymentConfirmationVisible(false)}>
            Back
          </Button>,
          <Button
            key="confirm"
            type="primary"
            loading={multiplePaymentSaving}
            disabled={multiplePaymentRentalIds.length === 0 || multiplePaymentRows.length === 0}
            onClick={handleSaveMultiplePayments}
          >
            Save Payments
          </Button>,
        ]}
        width={680}
        centered
        closeIcon={<CloseOutlined />}
        className="vendor-modal payment-confirmation-modal payment-confirmation-layout"
      >
        <div className="payment-confirmation-layout">
          <div className="payment-confirmation-layout-intro">
            <Text strong>Review payment details</Text>
            <Text type="secondary">Confirm the stalls and payment entries before saving.</Text>
          </div>

          <div className="payment-confirmation-layout-stats">
            <div className="payment-confirmation-layout-stat">
              <Text type="secondary">Vendor</Text>
              <Text strong>{multiplePaymentVendor?.name || 'N/A'}</Text>
            </div>
            <div className="payment-confirmation-layout-stat">
              <Text type="secondary">Stalls selected</Text>
              <Text strong>{selectedPaymentRentals.length}</Text>
            </div>
            <div className="payment-confirmation-layout-stat">
              <Text type="secondary">Payment rows</Text>
              <Text strong>{multiplePaymentRows.length}</Text>
            </div>
          </div>

          <section className="payment-confirmation-layout-section">
            <div className="payment-confirmation-layout-section-heading">
              <ShopOutlined />
              <Text strong>Selected stalls</Text>
            </div>
            <div className="payment-confirmation-layout-stalls">
              {selectedPaymentRentals.map(rental => (
                <Tag key={rental.rental_id}>
                  {rental.section_name} · {rental.stall_number}
                </Tag>
              ))}
            </div>
          </section>

          <section className="payment-confirmation-layout-section">
            <div className="payment-confirmation-layout-section-heading">
              <MoneyCollectOutlined />
              <Text strong>Payments to save</Text>
            </div>
            <div className="payment-confirmation-layout-rows">
              {multiplePaymentRows.map((row, index) => (
                <div className="payment-confirmation-layout-row" key={row.id}>
                  <span className="payment-confirmation-layout-row-number">{index + 1}</span>
                  <div className="payment-confirmation-layout-row-details">
                    <Text strong>{row.or_number || 'No OR number'}</Text>
                    <Text type="secondary">
                      {row.payment_date ? dayjs(row.payment_date).format('MMMM D, YYYY') : 'No payment date'}
                    </Text>
                    <Text type="secondary">Rent: {fmtMoney(Number(row.amount) || 0)}</Text>
                    <Text type="secondary">Electricity: {fmtMoney(Number(row.electricity_amount) || 0)}</Text>
                  </div>
                  <Text strong className="payment-confirmation-layout-row-amount">
                    {fmtMoney((Number(row.amount) || 0) + (Number(row.electricity_amount) || 0))}
                  </Text>
                </div>
              ))}
            </div>
          </section>

          <div className="payment-confirmation-layout-total">
            <Text>Total amount</Text>
            <Text strong>{fmtMoney(multiplePaymentsTotal)}</Text>
          </div>
        </div>
      </Modal>

      {/* Bulk Payment Modal */}
      <Modal
        title={
          <div className="vendor-modal-title">
            <BankOutlined />
            <span>Record Payment{selectedVendor?.name ? ` · ${selectedVendor.name}` : ''}</span>
          </div>
        }
        open={bulkPaymentModal}
        onCancel={() => setBulkPaymentModal(false)}
        footer={null}
        width={900}
        centered
        closeIcon={<CloseOutlined />}
        styles={{
          mask: {
            backgroundColor: 'rgba(20, 33, 61, 0.58)',
            backdropFilter: 'blur(6px)',
          },
        }}
        className="vendor-modal bulk-payment-modal"
      >
        <Form
          form={paymentForm}
          onFinish={handleBulkPaymentSubmit}
          layout="vertical"
          className="bulk-payment-form"
        >
          <Alert
            message="Select stalls and enter payment details. Rent and electricity are recorded separately."
            type="info"
            showIcon
            style={{ marginBottom: '16px' }}
          />

          <div className="payment-meta-grid">
            <div>
              <Text strong className="vendor-modal-field-label">OR Number *</Text>
              <Input
                placeholder="Enter Official Receipt Number"
                value={orNumber}
                onChange={(e) => setOrNumber(e.target.value)}
                maxLength={50}
              />
            </div>
            <div>
              <Text strong className="vendor-modal-field-label">Payment Date *</Text>
              <DatePicker
                value={paymentDate}
                onChange={(date) => setPaymentDate(date)}
                style={{ width: '100%' }}
                format="MMMM D, YYYY"
                placeholder="Select payment date"
                disabledDate={(current) => current && current > dayjs().endOf('day')}
              />
            </div>
          </div>

          {/* Enhanced Payment Summary */}
          {selectedRentals.length > 0 && (
            <div className="payment-summary-container">
              <div className="payment-summary-header">
                <div className="payment-summary-title">
                  <TrophyOutlined className="summary-icon" />
                  <Text strong>Payment Summary</Text>
                </div>
               
              </div>

              <div className="payment-summary-content">
                {(() => {
                  const summary = calculateBulkPaymentSummary();
                  if (!summary) return null;

                  const isAllSelected = selectedRentals.length === selectedVendor?.rentals?.filter(r => !isStallAlreadyPaidWithAdvance(r))?.length;
                  const showDetailedBreakdown = selectedRentals.length > 0;

                  return (
                    <>
                      {/* Professional Payment Summary Cards */}
                      <div className="payment-summary-cards">
                        <div className="payment-summary-card total-card">
                          <div className="payment-card-icon">
                            <MoneyCollectOutlined />
                          </div>
                          <div className="payment-card-value">
                            {fmtMoney(summary.totalAmount)}
                          </div>
                          <div className="payment-card-title">
                            <Text strong>Total Rent Amount</Text>
                           
                          </div>
                        </div>

                        <div className="payment-summary-card stalls-card">
                          <div className="payment-card-icon">
                            <ShopOutlined />
                          </div>
                          <div className="payment-card-value">
                            {summary.totalStalls}
                          </div>
                          <div className="payment-card-title">
                            <Text strong>Total Selected Stalls</Text>
                          </div>
                          <div className="payment-card-subtitle">
                            Stalls for payment
                          </div>
                        </div>

                        <div className="payment-summary-card breakdown-card">
                          <div className="payment-card-icon">
                            <TrophyOutlined />
                          </div>
                          <div className="payment-card-value">
                            {fmtMoney(summary.totalDailyRent)}
                          </div>
                          <div className="payment-card-title">
                            <Text strong>Daily Rent Total</Text>
                          </div>
                          <div className="payment-card-subtitle">
                            Missed: {fmtMoney(summary.totalMissedAmount)}
                          </div>
                        </div>
                      </div>

                      {/* Detailed Breakdown */}
                      {showDetailedBreakdown && (
                        <div className="summary-breakdown-section">
                          <div className="breakdown-header">
                            <Text strong>Payment Breakdown</Text>
                          </div>
                          
                          <div className="breakdown-content">
                            {/* Payment Type Distribution */}
                            <div className="breakdown-card">
                              <div className="breakdown-card-title">
                                <Text>Payment Type Distribution</Text>
                              </div>
                              <div className="payment-types-grid">
                                {Object.entries(summary.paymentTypeBreakdown).map(([type, count]) => (
                                  <div key={type} className="payment-type-item">
                                    <Tag color={getPaymentTypeColor(type)} className="payment-type-tag">
                                      {type.charAt(0).toUpperCase() + type.slice(1)}
                                    </Tag>
                                    <Text strong>{count}</Text>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Stall-by-Stall Breakdown */}
                            <div className="breakdown-card">
                              <div className="breakdown-card-title">
                                <Text>Stall Details</Text>
                              </div>
                              <div className="stall-breakdown-list">
                                {selectedRentals.map(rentalId => {
                                  const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
                                  if (!rental) return null;

                                  let amount = 0;
                                  let paymentType = 'daily';

                                  if (bulkPaymentMode && bulkPaymentData.amount > 0) {
                                    // Check if this is a daily payment scenario
                                    const dailyRent = parseFloat(rental.daily_rent || 0);
                                    const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
                                    
                                    // If bulk payment type is daily, use individual stall's daily rent
                                    if (bulkPaymentData.paymentType === 'daily') {
                                      amount = dailyRent;
                                      paymentType = 'daily';
                                    } else {
                                      // For other payment types, divide the total amount
                                      amount = selectedRentals.length > 1 ? 
                                        Math.round((bulkPaymentData.amount / selectedRentals.length) * 100) / 100 : 
                                        bulkPaymentData.amount;
                                      
                                      // Determine payment type based on amount
                                      // Use tolerance for floating point comparison
                                      const tolerance = 0.01;
                                      
                                      if (Math.abs(amount - dailyRent) <= tolerance) {
                                        paymentType = 'daily';
                                      } else if (amount > missedAmount + (rental.paid_today ? 0 : dailyRent) + dailyRent + tolerance) {
                                        paymentType = 'advance';
                                      } else if (amount >= missedAmount + (rental.paid_today ? 0 : dailyRent) - tolerance) {
                                        paymentType = 'fully paid';
                                      } else {
                                        paymentType = 'partial';
                                      }
                                    }
                                  } else {
                                    paymentType = bulkPaymentData.paymentType;
                                    const dailyRent = parseFloat(rental.daily_rent || 0);
                                    const missedAmount = parseFloat(rental.remaining_balance || 0) || (parseFloat(rental.missed_days || 0) * dailyRent);
                                    
                                    switch (paymentType) {
                                      case 'daily':
                                        amount = dailyRent;
                                        break;
                                      case 'fully paid':
                                        amount = missedAmount + (rental.paid_today ? 0 : dailyRent);
                                        break;
                                      case 'advance':
                                        amount = missedAmount + dailyRent + (bulkPaymentData.customAmount ? bulkPaymentData.amount - (missedAmount + dailyRent) : dailyRent);
                                        break;
                                      case 'partial':
                                        amount = bulkPaymentData.customAmount ? bulkPaymentData.amount : dailyRent;
                                        break;
                                      default:
                                        amount = dailyRent;
                                    }
                                  }
                                  amount = parseFloat(paymentForm.getFieldValue([`amount_${rentalId}`]) || 0);
                                  paymentType = paymentForm.getFieldValue([`payment_type_${rentalId}`]) || 'daily';

                                  return (
                                    <div key={rentalId} className="stall-breakdown-item">
                                      <div className="stall-info">
                                        <Text strong>{rental.section_name} - {rental.stall_number}</Text>
                                        <Tag color={getPaymentTypeColor(paymentType)} size="small">
                                          {paymentType}
                                        </Tag>
                                      </div>
                                      <div className="stall-amount">
                                        <Text strong>{fmtMoney(amount)}</Text>
                                        {(rental.remaining_balance || 0) > 0 && (
                                          <Text type="secondary" style={{ fontSize: '12px' }}>
                                            Missed: {fmtMoney(rental.remaining_balance || 0)}
                                          </Text>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Savings Information */}
                            {summary.savings > 0 && (
                              <div className="breakdown-card savings-card">
                                <div className="savings-content">
                                  <div className="savings-info">
                                    <Text strong>Potential Savings</Text>
                                    <Text type="secondary">With advance payment</Text>
                                  </div>
                                  <div className="savings-amount">
                                    <Text strong style={{ color: '#52c41a' }}>
                                      {fmtMoney(summary.savings)}
                                    </Text>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Bulk Payment Controls */}
          <div className="bulk-payment-controls">
            <div className="bulk-payment-controls-header">
              <Text strong>Bulk Payment</Text>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Checkbox
                  checked={bulkPaymentMode}
                  onChange={(e) => handleBulkPaymentMode(e.target.checked)}
                  disabled={selectedRentals.length <= 1}
                >
                  Enable bulk mode
                </Checkbox>
                {selectedRentals.length <= 1 && (
                  <Text type="secondary" style={{ fontSize: '12px' }}>
                    (Select 2+ stalls)
                  </Text>
                )}
              </div>
            </div>

              {bulkPaymentMode && (
                <div className="bulk-payment-control-fields">
                  <div style={{ flex: 1 }}>
                    <Text strong style={{ marginBottom: '8px', display: 'block' }}>Payment Type</Text>
                    <Radio.Group
                      value={bulkPaymentData.paymentType}
                      onChange={(e) => setBulkPaymentData(prev => ({ ...prev, paymentType: e.target.value }))}
                      size="small"
                    >
                      <Radio.Button value="daily">Daily</Radio.Button>
                      <Radio.Button value="partial">Partial</Radio.Button>
                      <Radio.Button value="fully paid">Full</Radio.Button>
                      <Radio.Button value="advance">Advance</Radio.Button>
                    </Radio.Group>
                  </div>
                  <div style={{ width: '150px' }}>
                    <Text strong style={{ marginBottom: '8px', display: 'block' }}>Amount</Text>
                    <InputNumber
                      style={{ width: '100%' }}
                      formatter={value => {
                        const roundedValue = value ? Math.round(parseFloat(value) * 100) / 100 : 0;
                        return `₱ ${roundedValue}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                      }}
                      parser={value => value.replace(/₱\s?|(,*)/g, '')}
                      min={0}
                      placeholder="Amount"
                      size="small"
                      value={bulkPaymentData.amount}
                      onChange={(value) => setBulkPaymentData(prev => ({ ...prev, amount: value, customAmount: true }))}
                    />
                  </div>
                  <div style={{ width: '120px' }}>
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Button
                        size="small"
                        block
                        onClick={applyBulkPaymentToAll}
                        type="primary"
                      >
                        Apply to All
                      </Button>
                      <Button
                        size="small"
                        block
                        onClick={() => {
                          const summary = calculateBulkPaymentSummary();
                          if (summary) {
                            setBulkPaymentData(prev => ({
                              ...prev,
                              amount: Math.round(summary.totalDailyRent * 100) / 100,
                              paymentType: 'daily'
                            }));
                          }
                        }}
                      >
                        All Daily ({fmtMoney(calculateBulkPaymentSummary()?.totalDailyRent || 0)})
                      </Button>
                    </Space>
                  </div>
                </div>
              )}

            </div>

          <div style={{ marginBottom: '16px' }}>
            <Checkbox
                  checked={selectedRentals.length > 0 && selectedRentals.length === selectedVendor?.rentals?.filter(r => !r.is_unoccupied && !isStallAlreadyPaidWithAdvance(r))?.length}
              indeterminate={
                selectedRentals.length > 0 && selectedRentals.length < selectedVendor?.rentals?.filter(r => !r.is_unoccupied && !isStallAlreadyPaidWithAdvance(r))?.length
              }
              onChange={(e) => handleSelectAllRentals(selectedVendor?.rentals || [], e.target.checked)}
            >
              <Text strong>Select All ({selectedRentals.length} selected)</Text>
            </Checkbox>
          </div>

          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {selectedVendor?.rentals?.map((rental) => (
              <div
                key={rental.rental_id}
                className={`payment-rental-option${selectedRentals.includes(rental.rental_id) ? ' is-selected' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
                  <Checkbox
                    checked={selectedRentals.includes(rental.rental_id)}
                    onChange={(e) => handleRentalSelection(rental.rental_id, e.target.checked)}
                    disabled={rental.is_unoccupied || isStallAlreadyPaidWithAdvance(rental)}
                  />
                  <div style={{ marginLeft: '12px', flex: 1 }}>
                    <Text strong>{rental.section_name} - {rental.stall_number}</Text>
                    <div style={{ marginTop: '4px' }}>
                      <Tag color={getStatusColor(rental.status)} style={{ borderRadius: '4px' }}>
                        {rental.is_unoccupied ? 'Removed' : rental.status}
                      </Tag>
                      {(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0) > 0 && (
                        <Text type="secondary" style={{ fontSize: '12px' }}>
                          Balance: {fmtMoney(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0)}
                        </Text>
                      )}
                      {isStallAlreadyPaidWithAdvance(rental) && (
                        <Tag color="green" style={{ marginLeft: '4px' }}>
                          Already paid
                        </Tag>
                      )}
                    </div>
                  </div>
                </div>

                {selectedRentals.includes(rental.rental_id) && (
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '250px' }}>
                      <Text strong style={{ marginBottom: '8px', display: 'block' }}>Payment Type</Text>
                      <Radio.Group
                        key={`payment_type_${rental.rental_id}_${stallRenderKey}`}
                        value={paymentForm.getFieldValue([`payment_type_${rental.rental_id}`]) || (rental.is_monthly ? 'monthly' : 'daily')}
                        onChange={(e) => handlePaymentTypeChange(rental.rental_id, e.target.value)}
                        disabled={bulkPaymentMode}
                        size="small"
                      >
                        {rental.is_monthly ? (
                          <>
                            <Radio.Button value="monthly">Monthly</Radio.Button>
                            <Radio.Button value="partial">Partial</Radio.Button>
                            <Radio.Button value="advance">Advance</Radio.Button>
                          </>
                        ) : (
                          <>
                            <Radio.Button value="daily">Daily</Radio.Button>
                            <Radio.Button value="partial">Partial</Radio.Button>
                            <Radio.Button value="fully paid">Full</Radio.Button>
                            <Radio.Button value="advance">Advance</Radio.Button>
                          </>
                        )}
                      </Radio.Group>
                    </div>
                    <div style={{ width: '150px' }}>
                      <Form.Item
                        key={`amount_${rental.rental_id}_${stallRenderKey}`}
                        name={`amount_${rental.rental_id}`}
                        label="Rent Amount"
                        style={{ marginBottom: 0 }}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          formatter={value => {
                            const roundedValue = value ? Math.round(parseFloat(value) * 100) / 100 : 0;
                            return `₱ ${roundedValue}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                          }}
                          parser={value => value.replace(/₱\s?|(,*)/g, '')}
                          min={0}
                          placeholder="Amount"
                          size="small"
                          onChange={(value) => handleAmountChange(rental.rental_id, value)}
                          disabled={bulkPaymentMode}
                        />
                      </Form.Item>
                    </div>
                    <div style={{ width: '150px' }}>
                      <Form.Item
                        key={`electricity_amount_${rental.rental_id}_${stallRenderKey}`}
                        name={`electricity_amount_${rental.rental_id}`}
                        label="Electricity"
                        style={{ marginBottom: 0 }}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          formatter={value => {
                            const roundedValue = value ? Math.round(parseFloat(value) * 100) / 100 : 0;
                            return `₱ ${roundedValue}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                          }}
                          parser={value => value.replace(/₱\s?|(,*)/g, '')}
                          min={0}
                          max={99999999.99}
                          precision={2}
                          placeholder="0.00"
                          size="small"
                        />
                      </Form.Item>
                    </div>
                    <div style={{ width: '100px' }}>
                      <Space direction="vertical" size="small" style={{ width: '100%' }}>
                        {rental.is_monthly ? (
                          <Button
                            size="small"
                            block
                            onClick={() => {
                              const amount = Math.round(parseFloat(rental.monthly_rent) * 100) / 100;
                              handleAmountChange(rental.rental_id, amount);
                              handlePaymentTypeChange(rental.rental_id, 'monthly');
                            }}
                            disabled={bulkPaymentMode}
                            style={{ 
                              fontSize: '11px',
                              padding: '4px 8px',
                              height: 'auto',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            Monthly ({fmtMoney(rental.monthly_rent)})
                          </Button>
                        ) : (
                          <Button
                            size="small"
                            block
                            onClick={() => {
                              const amount = Math.round(parseFloat(rental.daily_rent) * 100) / 100;
                              handleAmountChange(rental.rental_id, amount);
                            }}
                            disabled={bulkPaymentMode}
                            style={{ 
                              fontSize: '11px',
                              padding: '4px 8px',
                              height: 'auto',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            Daily ({fmtMoney(rental.daily_rent)})
                          </Button>
                        )}
                        {(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0) > 0 && !rental.is_monthly && (
                          <Button
                            size="small"
                            block
                            onClick={() => {
                              const currentMonthBalance = rental.monthly_balances?.[new Date().getMonth()]?.balance || 0;
                              const fullAmount = Math.round((currentMonthBalance + (rental.paid_today ? 0 : rental.daily_rent)) * 100) / 100;
                              handleAmountChange(rental.rental_id, fullAmount);
                              handlePaymentTypeChange(rental.rental_id, 'fully paid');
                            }}
                            disabled={bulkPaymentMode}
                            style={{ 
                              fontSize: '11px',
                              padding: '4px 8px',
                              height: 'auto',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            Full ({fmtMoney((rental.monthly_balances?.[new Date().getMonth()]?.balance || 0) + (rental.paid_today ? 0 : rental.daily_rent))})
                          </Button>
                        )}
                        {(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0) > 0 && (
                          <Button
                            size="small"
                            block
                            type="primary"
                            onClick={() => {
                              const currentMonthBalance = rental.monthly_balances?.[new Date().getMonth()]?.balance || 0;
                              handleAmountChange(rental.rental_id, currentMonthBalance);
                              handlePaymentTypeChange(rental.rental_id, 'partial');
                            }}
                            disabled={bulkPaymentMode}
                            style={{ 
                              fontSize: '11px',
                              padding: '4px 8px',
                              height: 'auto',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            Balance ({fmtMoney(rental.monthly_balances?.[new Date().getMonth()]?.balance || 0)})
                          </Button>
                        )}
                      </Space>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'right', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #f0f0f0' }}>
            <Space>
              <Button onClick={() => setBulkPaymentModal(false)}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={processingPayment}
                disabled={selectedRentals.length === 0}
              >
                {processingPayment ? 'Processing...' : `Pay ${selectedRentals.length} Stall${selectedRentals.length !== 1 ? 's' : ''}`}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      <Modal
        title={
          <div className="vendor-modal-title">
            <DollarOutlined />
            <span>Pay Removed Rental Balance</span>
          </div>
        }
        open={unoccupiedPaymentModal}
        onCancel={() => {
          setUnoccupiedPaymentModal(false);
          setSelectedUnoccupiedRental(null);
        }}
        onOk={handleUnoccupiedPayment}
        confirmLoading={processingUnoccupiedPayment}
        okText="Record Payment"
        okButtonProps={{ disabled: !selectedUnoccupiedRental || Number(unoccupiedPaymentAmount) <= 0 }}
        destroyOnClose
        centered
        width={560}
        closeIcon={<CloseOutlined />}
        className="vendor-modal removed-payment-modal"
      >
        {selectedVendor && (
          <Space direction="vertical" size="middle" className="removed-payment-form">
            <div style={{ width: '100%' }}>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>Section & Stall</Text>
              <Select
                aria-label="Select removed section and stall to pay"
                placeholder="Select a removed stall with a balance"
                value={selectedUnoccupiedRental?.key}
                loading={unoccupiedBalanceLoading}
                disabled={unoccupiedBalanceLoading}
                options={getUnoccupiedRentalGroups(selectedVendor).map(rentalGroup => ({
                    value: rentalGroup.key,
                    label: `${rentalGroup.section_name} - ${rentalGroup.stall_number} · ${fmtMoney(rentalGroup.remaining_balance)} due`,
                  }))}
                style={{ width: '100%' }}
                onChange={(rentalGroupKey) => {
                  const rentalGroup = getUnoccupiedRentalGroups(selectedVendor)
                    .find(group => group.key === rentalGroupKey);
                  setSelectedUnoccupiedRental(rentalGroup || null);
                  setUnoccupiedPaymentAmount(Number(rentalGroup?.remaining_balance) || 0);
                }}
              />
            </div>
            {selectedUnoccupiedRental && (
              <>
                <Alert
                  type="info"
                  showIcon
                  message={`Remaining balance: ${fmtMoney(selectedUnoccupiedRental.remaining_balance)}`}
                  description="This payment will be recorded against the removed rental. Its exit date and stall status will not change."
                />
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>Amount</Text>
              <InputNumber
                aria-label="Removed rental payment amount"
                min={0.01}
                max={Number(selectedUnoccupiedRental.remaining_balance)}
                precision={2}
                value={unoccupiedPaymentAmount}
                onChange={(value) => setUnoccupiedPaymentAmount(value ?? 0)}
                formatter={(value) => `₱ ${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                parser={(value) => value.replace(/₱\s?|(,*)/g, '')}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>Payment Date</Text>
              <DatePicker
                value={unoccupiedPaymentDate}
                onChange={setUnoccupiedPaymentDate}
                format="MMMM D, YYYY"
                disabledDate={(current) => current && current > dayjs().endOf('day')}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>OR Number (optional)</Text>
              <Input
                inputMode="numeric"
                value={unoccupiedOrNumber}
                onChange={(event) => setUnoccupiedOrNumber(event.target.value.replace(/\D/g, ''))}
                maxLength={19}
                placeholder="Enter receipt number"
              />
            </div>
              </>
            )}
          </Space>
        )}
      </Modal>

      {/* Monthly Breakdown Modal */}
      <Modal
        title={
          <div className="vendor-modal-title">
            <CalendarOutlined />
            <span>Monthly Balance Breakdown - {selectedVendorForBreakdown?.name}</span>
          </div>
        }
        open={monthlyBreakdownModal}
        onCancel={() => setMonthlyBreakdownModal(false)}
        footer={[
          <Button key="close" onClick={() => setMonthlyBreakdownModal(false)}>
            Close
          </Button>
        ]}
        width={1000}
        centered
        closeIcon={<CloseOutlined />}
        styles={{
          mask: {
            backgroundColor: 'rgba(20, 33, 61, 0.58)',
            backdropFilter: 'blur(6px)',
          },
        }}
        className="vendor-modal monthly-breakdown-modal"
      >
        {selectedVendorForBreakdown && (
          <div>
            <div className="modal-intro">
              <Text type="secondary">
                Monthly balance calculation: (Daily Rent × Days in Month) - Payments Made
              </Text>
            </div>
            
            <Table
              className="modal-data-table"
              dataSource={selectedVendorForBreakdown.monthly_balances || []}
              rowKey={(record, index) => index}
              columns={[
                {
                  title: 'Month',
                  dataIndex: 'month',
                  key: 'month',
                  render: (month, record, index) => {
                    const currentMonth = new Date().getMonth();
                    const isPastMonth = index < currentMonth;
                    const isCurrentMonth = index === currentMonth;
                    const isFutureMonth = index > currentMonth;
                    
                    return (
                      <Tag 
                        color={
                          isPastMonth ? 'orange' : 
                          isCurrentMonth ? 'blue' : 
                          'default'
                        } 
                        style={{ fontWeight: 'bold' }}
                      >
                        {month}
                        {isPastMonth && ' (Past)'}
                        {isCurrentMonth && ' (Current)'}
                        {isFutureMonth && ' (Future)'}
                      </Tag>
                    );
                  },
                },
                {
                  title: 'Monthly Rate',
                  dataIndex: 'monthly_rate',
                  key: 'monthly_rate',
                  align: 'right',
                  render: (amount) => (
                    <Text strong>{fmtMoney(amount)}</Text>
                  ),
                },
                {
                  title: 'Payment',
                  dataIndex: 'payment',
                  key: 'payment',
                  align: 'right',
                  render: (amount) => (
                    <Text style={{ color: '#52c41a' }}>{fmtMoney(amount)}</Text>
                  ),
                },
                {
                  title: 'Balance',
                  dataIndex: 'balance',
                  key: 'balance',
                  align: 'right',
                  render: (amount) => (
                    <Text strong style={{ 
                      color: amount > 0 ? '#ff4d4f' : '#52c41a' 
                    }}>
                      {fmtMoney(amount)}
                    </Text>
                  ),
                },
                {
                  title: 'Deposit',
                  dataIndex: 'deposit',
                  key: 'deposit',
                  align: 'right',
                  render: (amount, record) => {
                    const deposit = Math.max(0, record.payment - record.monthly_rate);
                    if (deposit > 0) {
                      return (
                        <div>
                          <Text strong style={{ color: '#52c41a' }}>
                            {fmtMoney(deposit)}
                          </Text>
                        
                        </div>
                      );
                    }
                    return <Text type="secondary">-</Text>;
                  },
                },
              ]}
              pagination={false}
              size="small"
              summary={(pageData) => {
                const totalMonthlyRate = pageData.reduce((sum, record) => sum + (record.monthly_rate || 0), 0);
                const totalPayment = pageData.reduce((sum, record) => sum + (record.payment || 0), 0);
                const totalBalance = pageData.reduce((sum, record) => sum + (record.balance || 0), 0);
                const totalDeposit = pageData.reduce((sum, record) => {
                  const deposit = Math.max(0, record.payment - record.monthly_rate);
                  return sum + deposit;
                }, 0);
                
                return (
                  <Table.Summary>
                    <Table.Summary.Row style={{ backgroundColor: '#fafafa' }}>
                      <Table.Summary.Cell index={0}>
                        <Text strong style={{ fontSize: '14px' }}>TOTAL</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={1}  align="right">
                        <Text strong style={{ fontSize: '14px' }}>{fmtMoney(totalMonthlyRate)}</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={2}  align="right">
                        <Text strong style={{ fontSize: '14px', color: '#52c41a' }}>
                          {fmtMoney(totalPayment)}
                        </Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={3}  align="right">
                        <Text strong style={{ 
                          fontSize: '14px',
                          color: totalBalance > 0 ? '#ff4d4f' : '#52c41a' 
                        }}>
                          {fmtMoney(totalBalance)}
                        </Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={4}  align="right">
                        <Text strong style={{ fontSize: '14px', color: '#52c41a' }}>
                          {fmtMoney(totalDeposit)}
                        </Text>
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                );
              }}
            />
            
            <div style={{ marginTop: '16px', padding: '12px', background: '#f0f9ff', borderRadius: '6px' }}>
              <Text strong style={{ color: '#1890ff' }}>
                💡 Note: This shows the monthly balance for each month. 
                Positive balance means payment is still due for that month.
              </Text>
            </div>
          </div>
        )}
      </Modal>

      {/* Month Selection Modal */}
      <Modal
        title={
          <div className="vendor-modal-title">
            <CalendarTwoTone />
            <span>Select Rent Months - {selectedVendorForMonthPayment?.name}</span>
          </div>
        }
        open={monthSelectionModal}
        onCancel={() => {
          monthPaymentAnalysisRequestId.current += 1;
          setMonthSelectionModal(false);
          setMonthPaymentAnalysisLoading(false);
          setSelectedVendorForMonthPayment(null);
        }}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              monthPaymentAnalysisRequestId.current += 1;
              setMonthSelectionModal(false);
              setMonthPaymentAnalysisLoading(false);
              setSelectedVendorForMonthPayment(null);
            }}
          >
            Cancel
          </Button>,
          <Button
            key="pay"
            type="primary"
            onClick={handlePaySelectedMonthsBalance}
            disabled={monthPaymentAnalysisLoading || selectedMonths.length === 0 || !orNumber.trim()}
            loading={processingPayment}
          >
            Record Payment ({selectedMonths.length})
          </Button>
        ]}
        width={900}
        centered
        closeIcon={<CloseOutlined />}
        styles={{
          mask: {
            backgroundColor: 'rgba(20, 33, 61, 0.58)',
            backdropFilter: 'blur(6px)',
          },
        }}
        className="vendor-modal month-selection-modal"
      >
        {monthPaymentAnalysisLoading ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <Spin tip="Loading Vendor Analysis balances..." />
          </div>
        ) : selectedVendorForMonthPayment && (
          <div className="month-selection-content">
            <div className="modal-intro">
              <Text type="secondary">
                Select the rent month(s) this payment should cover. The payment date records when the money was received.
              </Text>
            </div>
            
            <div style={{ marginBottom: 16, padding: '10px 12px', borderRadius: 8, background: '#f0f7ff' }}>
              <Text strong style={{ color: '#1b4f72' }}>
                Rent balance year: {selectedMonthsYear}
              </Text>
              <Text type="secondary" style={{ display: 'block', marginTop: 3 }}>
                Select the month the rent is for. The payment date stays the actual date the money was received.
              </Text>
            </div>

            <div className="payment-meta-grid">
              <div>
                <Text strong className="vendor-modal-field-label">OR Number *</Text>
                <Input
                  placeholder="Enter Official Receipt Number"
                  value={orNumber}
                  onChange={(e) => setOrNumber(e.target.value)}
                  maxLength={50}
                />
              </div>
              <div>
                <Text strong className="vendor-modal-field-label">Payment date (received) *</Text>
                <DatePicker
                  value={paymentDate}
                  onChange={(date) => setPaymentDate(date)}
                  style={{ width: '100%' }}
                  format="MMMM D, YYYY"
                  placeholder="Select payment date"
                  disabledDate={(current) => current && current > dayjs().endOf('day')}
                />
                <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>
                  This is the actual date the payment was received.
                </Text>
              </div>
            </div>
            
            <div className="custom-payment-amount-field">
              <Text strong className="vendor-modal-field-label">Amount received (optional)</Text>
              <Input
                type="number"
                min={0.01}
                max={availableMonthsTotalBalance || undefined}
                step="0.01"
                placeholder="Leave blank to pay the full selected balance"
                value={customPaymentAmount}
                onChange={(e) => handleCustomPaymentAmountChange(e.target.value)}
                prefix="₱"
                style={{ width: '100%' }}
              />
              <Text type="secondary" style={{ fontSize: '12px', marginTop: '4px', display: 'block' }}>
                Leave blank to pay the full outstanding balance for the selected month(s).
              </Text>
              <Text type="secondary" style={{ fontSize: '12px', display: 'block' }}>
                Enter an amount to automatically select the earliest outstanding month(s). You can also adjust the selection manually.
              </Text>
            </div>
            
            <div className="month-selection-grid">
              {selectedVendorForMonthPayment.monthly_balances?.map((monthData, index) => {
                const currentMonth = new Date().getMonth();
                const currentYear = dayjs().year();
                const isPastMonth = selectedMonthsYear < currentYear
                  || (selectedMonthsYear === currentYear && index < currentMonth);
                const isCurrentMonth = selectedMonthsYear === currentYear && index === currentMonth;
                const isFutureMonth = selectedMonthsYear > currentYear
                  || (selectedMonthsYear === currentYear && index > currentMonth);
                const hasBalance = monthData.balance > 0;
                const isSelected = selectedMonths.includes(index);
                const allocatedAmount = selectedMonthsAllocationPreview[index] || 0;
                
                return (
                  <div
                    key={index}
                    className={`month-selection-option${isSelected ? ' is-selected' : ''}${hasBalance ? ' has-balance' : ' no-balance'}`}
                    role="checkbox"
                    tabIndex={hasBalance ? 0 : -1}
                    aria-checked={isSelected}
                    aria-disabled={!hasBalance}
                    onClick={() => hasBalance && handleMonthSelection(index)}
                    onKeyDown={(event) => {
                      if (hasBalance && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        handleMonthSelection(index);
                      }
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <Tag 
                        color={
                          isPastMonth ? 'orange' : 
                          isCurrentMonth ? 'blue' : 
                          'default'
                        } 
                        style={{ fontWeight: 'bold' }}
                      >
                        {monthData.month} {selectedMonthsYear}
                        {isPastMonth && ' · Past due'}
                        {isCurrentMonth && ' · Current'}
                        {isFutureMonth && ' · Future'}
                      </Tag>
                      <Checkbox checked={isSelected} disabled={!hasBalance} />
                    </div>
                    
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>
                      Monthly Rate: <Text strong>{fmtMoney(monthData.monthly_rate)}</Text>
                    </div>
                    
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>
                      Payment: <Text style={{ color: '#52c41a' }}>{fmtMoney(monthData.payment)}</Text>
                    </div>
                    
                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                      Balance: <Text strong style={{ 
                        color: monthData.balance > 0 ? '#ff4d4f' : '#52c41a' 
                      }}>
                        {fmtMoney(monthData.balance)}
                      </Text>
                    </div>

                    {allocatedAmount > 0 && (
                      <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                        This payment: <Text strong style={{ color: '#1890ff' }}>{fmtMoney(allocatedAmount)}</Text>
                      </div>
                    )}
                    
                    {!hasBalance && (
                      <div style={{ fontSize: '11px', color: '#999', fontStyle: 'italic' }}>
                        No balance to pay
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            
            <div className="month-selection-summary">
              <Text strong style={{ color: '#1890ff' }}>
                Selected rent month(s): {selectedMonths.length}
              </Text>
              {selectedMonths.length > 0 && (
                <>
                  <div style={{ marginTop: '4px' }}>
                    <Text type="secondary">
                      Applying to: {selectedMonthsLabel}
                    </Text>
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    <Text type="secondary">
                      Selected outstanding balance: {fmtMoney(selectedMonthsTotalBalance)}
                    </Text>
                  </div>
                  {customPaymentAmount && (
                    <div style={{ marginTop: '4px' }}>
                      <Text type="warning">
                        Amount received: {fmtMoney(Number(customPaymentAmount) || 0)}
                      </Text>
                    </div>
                  )}
                </>
              )}
              <div style={{ marginTop: '4px' }}>
                <Text type="secondary">
                  Payment received: {paymentDate?.format('MMMM D, YYYY') || 'Choose a date'}
                </Text>
              </div>
              {!orNumber.trim() && (
                <div style={{ marginTop: '4px' }}>
                  <Text type="danger" style={{ fontSize: '12px' }}>
                    ⚠️ Please enter OR number to proceed
                  </Text>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        title={
          <div className="vendor-modal-title">
            <ClockCircleOutlined />
            <span>Pay Past-Year Balance{pastYearPaymentVendor?.name ? ` · ${pastYearPaymentVendor.name}` : ''}</span>
          </div>
        }
        open={pastYearPaymentModalVisible}
        onCancel={() => setPastYearPaymentModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setPastYearPaymentModalVisible(false)}>
            Cancel
          </Button>,
          <Button
            key="save"
            type="primary"
            onClick={handleSavePastYearPayment}
            disabled={
              pastYearBalancesLoading
              || !pastYearPaymentBalances
              || getSelectedPastYearRentals().length === 0
              || !pastYearPaymentAmount
              || Number(pastYearPaymentAmount) <= 0
              || (
                getPastYearTotalBalance() > 0
                && Number(pastYearPaymentAmount) > getPastYearTotalBalance()
              )
              || !pastYearPaymentOrNumber.trim()
            }
            loading={pastYearPaymentSaving}
          >
            Record Payment
          </Button>,
        ]}
        width={900}
        centered
        closeIcon={<CloseOutlined />}
        className="vendor-modal month-selection-modal"
      >
        {pastYearPaymentVendor && (
          <div className="month-selection-content">
            <Alert
              message={
                getSelectedPastYearRentals().length === 0
                  ? 'Select one or more stalls to see their past-year balance and apply this payment.'
                  : getPastYearTotalBalance() === 0
                    ? `No ${pastYearPaymentYear} balance is outstanding for the selected stalls. You can still record this payment; it will count as a collection on the payment date but will not reduce a balance.`
                    : `The payment is recorded on its actual payment date and applied across the selected stalls' past-year balances.`
              }
              type={getSelectedPastYearRentals().length > 0 && getPastYearTotalBalance() === 0 ? 'warning' : 'info'}
              showIcon
            />

            <div className="multiple-payment-stall-selection">
              <Text strong className="modal-section-heading">Stall</Text>
              <div className="multiple-payment-stall-selection-toolbar">
                <Checkbox
                  checked={getPastYearRentals().length > 0
                    && getSelectedPastYearRentals().length === getPastYearRentals().length}
                  indeterminate={getSelectedPastYearRentals().length > 0
                    && getSelectedPastYearRentals().length < getPastYearRentals().length}
                  onChange={(event) => {
                    setPastYearPaymentRentalIds(
                      event.target.checked
                        ? getPastYearRentals().map((rental) => rental.rental_id)
                        : []
                    );
                    setPastYearPaymentAmount('');
                  }}
                  disabled={pastYearBalancesLoading || pastYearPaymentSaving || getPastYearRentals().length === 0}
                >
                  <Text strong>Select All ({getSelectedPastYearRentals().length} selected)</Text>
                </Checkbox>
              </div>
              <div className="multiple-payment-stall-list">
                {(pastYearPaymentBalances?.rentals || []).map((rental) => {
                  const isSelected = pastYearPaymentRentalIds.includes(rental.rental_id);

                  return (
                    <div
                      key={rental.rental_id}
                      className={`payment-rental-option${isSelected ? ' is-selected' : ''}`}
                    >
                      <div className="multiple-payment-stall-option">
                        <Checkbox
                          checked={isSelected}
                          onChange={(event) => {
                            const isChecked = event.target.checked;
                            setPastYearPaymentRentalIds((rentalIds) => (
                              isChecked
                                ? [...rentalIds, rental.rental_id]
                                : rentalIds.filter((rentalId) => rentalId !== rental.rental_id)
                            ));
                            setPastYearPaymentAmount('');
                          }}
                          disabled={pastYearBalancesLoading || pastYearPaymentSaving}
                          aria-label={`Select ${rental.section_name} stall ${rental.stall_number}`}
                        />
                        <div className="multiple-payment-stall-details">
                          <Text strong>{rental.section_name} - {rental.stall_number}</Text>
                          <div className="multiple-payment-stall-meta">
                            <Tag color={getStatusColor(rental.status)} className="multiple-payment-stall-status">
                              {rental.status}
                            </Tag>
                            <Text type="secondary">Balance: {fmtMoney(rental.total_balance)}</Text>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!pastYearBalancesLoading && pastYearPaymentBalances?.rentals?.length === 0 && (
                  <Alert
                    message="This vendor has no stalls available."
                    type="warning"
                    showIcon
                  />
                )}
              </div>
            </div>

            <div className="payment-meta-grid">
              <div>
                <Text strong className="vendor-modal-field-label">Balance Year *</Text>
                <Select
                  value={pastYearPaymentYear}
                  showSearch
                  optionFilterProp="label"
                  options={Array.from(
                    { length: Math.max(0, dayjs().year() - 1900) },
                    (_, index) => {
                      const year = dayjs().year() - index - 1;
                      return { value: year, label: String(year) };
                    }
                  )}
                  onChange={handlePastYearChange}
                  disabled={pastYearBalancesLoading || pastYearPaymentSaving}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <Text strong className="vendor-modal-field-label">Payment Date *</Text>
                <DatePicker
                  value={pastYearPaymentDate}
                  onChange={setPastYearPaymentDate}
                  style={{ width: '100%' }}
                  format="MMMM D, YYYY"
                  disabledDate={(current) => current && current > dayjs().endOf('day')}
                />
              </div>
              <div>
                <Text strong className="vendor-modal-field-label">OR Number *</Text>
                <Input
                  value={pastYearPaymentOrNumber}
                  onChange={(event) => setPastYearPaymentOrNumber(event.target.value)}
                  maxLength={50}
                  placeholder="Enter Official Receipt Number"
                />
              </div>
              <div>
                <Text strong className="vendor-modal-field-label">Payment Amount *</Text>
                <InputNumber
                  value={pastYearPaymentAmount === '' ? null : Number(pastYearPaymentAmount)}
                  onChange={(value) => setPastYearPaymentAmount(value === null ? '' : String(value))}
                  min={0.01}
                  max={99999999.99}
                  precision={2}
                  prefix="₱"
                  placeholder="Enter the amount being paid"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <Text type="secondary" style={{ display: 'block', margin: '12px 0' }}>
              The amount is applied automatically month-first across the selected stalls, starting with the earliest outstanding month in the selected year.
            </Text>

            {pastYearBalancesLoading && (
              <Text type="secondary">Loading {pastYearPaymentYear} balances...</Text>
            )}

            {!pastYearBalancesLoading && pastYearPaymentBalances && (
              <div className="month-selection-grid">
                {getPastYearMonthlyBalances().map((monthData, monthIndex) => {
                  const hasBalance = Number(monthData.balance) > 0;
                  const allocatedAmount = getPastYearAllocationPreview()[monthIndex] || 0;

                  return (
                    <div
                      key={monthData.month_index}
                      className={`month-selection-option${allocatedAmount > 0 ? ' is-selected' : ''}${hasBalance ? ' has-balance' : ' no-balance'}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <Tag color={hasBalance ? 'orange' : 'default'} style={{ fontWeight: 'bold' }}>
                          {monthData.month} {pastYearPaymentYear}
                        </Tag>
                      </div>
                      <div style={{ fontSize: 12, marginBottom: 4 }}>
                        Payments applied: <Text style={{ color: '#52c41a' }}>{fmtMoney(monthData.payment)}</Text>
                      </div>
                      <div style={{ fontSize: 12 }}>
                        Balance: <Text strong style={{ color: hasBalance ? '#ff4d4f' : '#52c41a' }}>
                          {fmtMoney(monthData.balance)}
                        </Text>
                      </div>
                      {allocatedAmount > 0 && (
                        <div style={{ fontSize: 12, marginTop: 4 }}>
                          This payment: <Text strong style={{ color: '#1890ff' }}>{fmtMoney(allocatedAmount)}</Text>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {pastYearPaymentBalances && (
              <div className="month-selection-summary">
                {getSelectedPastYearRentals().length > 0 ? (
                  <Text strong style={{ color: '#1890ff' }}>
                    Selected stalls outstanding balance: {fmtMoney(getPastYearTotalBalance())}
                  </Text>
                ) : (
                  <Text type="secondary">Select one or more stalls to view their monthly balances.</Text>
                )}
                <div style={{ marginTop: 4 }}>
                  <Text type="secondary">
                    {pastYearPaymentAmount
                      ? `${fmtMoney(Number(pastYearPaymentAmount) || 0)} will be included in ${pastYearPaymentDate?.year()} collections.`
                      : `Enter a payment amount to preview its allocation across ${pastYearPaymentYear}.`}
                  </Text>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Payment Confirmation Modal */}
      <Modal
        title={
          <div className="vendor-modal-title">
            <CheckCircleOutlined />
            <span>Confirm Payment{selectedVendor?.name ? ` · ${selectedVendor.name}` : ''}</span>
          </div>
        }
        open={confirmationModal}
        onCancel={() => {
          setConfirmationModal(false);
          setPendingPaymentData(null);
        }}
        footer={[
          <Button key="cancel" onClick={() => {
            setConfirmationModal(false);
            setPendingPaymentData(null);
          }}>
            Back
          </Button>,
          <Button
            key="confirm"
            type="primary"
            loading={processingPayment}
            onClick={confirmPayment}
          >
            Confirm Payment
          </Button>
        ]}
        width={680}
        centered
        closeIcon={<CloseOutlined />}
        className="vendor-modal payment-confirmation-modal payment-confirmation-layout"
      >
        {pendingPaymentData && (
          <div className="payment-confirmation-layout">
            <div className="payment-confirmation-layout-intro">
              <Text strong>Review payment details</Text>
              <Text type="secondary">Confirm the receipt, payment date, and stall allocations before saving.</Text>
            </div>

            <div className="payment-confirmation-layout-stats">
              <div className="payment-confirmation-layout-stat">
                <Text type="secondary">Vendor</Text>
                <Text strong>{selectedVendor?.name || 'N/A'}</Text>
              </div>
              <div className="payment-confirmation-layout-stat">
                <Text type="secondary">Stalls selected</Text>
                <Text strong>{pendingPaymentData.rental_ids.length}</Text>
              </div>
              <div className="payment-confirmation-layout-stat">
                <Text type="secondary">Payment date</Text>
                <Text strong>
                  {pendingPaymentData.payment_date
                    ? dayjs(pendingPaymentData.payment_date).format('MMMM D, YYYY')
                    : 'N/A'}
                </Text>
              </div>
            </div>

            <section className="payment-confirmation-layout-section">
              <div className="payment-confirmation-layout-section-heading">
                <ShopOutlined />
                <Text strong>Stall allocations</Text>
              </div>
              <div className="payment-confirmation-layout-rows">
                {pendingPaymentData.rental_ids.map((rentalId, index) => {
                  const rental = selectedVendor?.rentals?.find(r => r.rental_id === rentalId);
                  if (!rental) return null;

                  return (
                    <div className="payment-confirmation-layout-row" key={rentalId}>
                      <span className="payment-confirmation-layout-row-number">{index + 1}</span>
                      <div className="payment-confirmation-layout-row-details">
                        <Text strong>{rental.section_name} · {rental.stall_number}</Text>
                        <Text type="secondary">
                          {pendingPaymentData.payment_types[index]} · OR {pendingPaymentData.or_number}
                        </Text>
                        <Text type="secondary">
                          Rent: {fmtMoney(pendingPaymentData.amounts[index])} · Electricity: {fmtMoney(pendingPaymentData.electricity_amounts?.[index] || 0)}
                        </Text>
                      </div>
                      <Text strong className="payment-confirmation-layout-row-amount">
                        {fmtMoney(
                          pendingPaymentData.amounts[index]
                          + (pendingPaymentData.electricity_amounts?.[index] || 0)
                        )}
                      </Text>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="payment-confirmation-layout-total">
              <Text>Rent total</Text>
              <Text strong>
                {fmtMoney(pendingPaymentData.amounts.reduce((sum, amount) => sum + amount, 0))}
              </Text>
            </div>
            <div className="payment-confirmation-layout-total">
              <Text>Electricity total</Text>
              <Text strong>
                {fmtMoney((pendingPaymentData.electricity_amounts || []).reduce((sum, amount) => sum + amount, 0))}
              </Text>
            </div>
            <div className="payment-confirmation-layout-total">
              <Text>Combined total</Text>
              <Text strong>
                {fmtMoney(
                  pendingPaymentData.amounts.reduce((sum, amount) => sum + amount, 0)
                  + (pendingPaymentData.electricity_amounts || []).reduce((sum, amount) => sum + amount, 0)
                )}
              </Text>
            </div>

            <Alert
              message="Please review all payment allocations before confirming."
              type="warning"
              showIcon
            />
          </div>
        )}
      </Modal>

      {/* Deposit Consumption Modal */}
      <Modal
        title={
          <div className="vendor-modal-title">
            <MoneyCollectOutlined />
            <span>Apply Deposit · {selectedVendor?.name}</span>
          </div>
        }
        open={depositConsumptionModal}
        onCancel={() => {
          depositMonthlyBreakdownRequestId.current += 1;
          setDepositConsumptionModal(false);
          setSelectedMonthsForDeposit([]);
          setSelectedPaymentForDeposit(null);
          setSelectedRentals([]);
          setUseDeposit(false);
          setCustomDepositAmount('');
          setDepositAmountMode('full');
        }}
        footer={[
          <Button key="cancel" onClick={() => {
            depositMonthlyBreakdownRequestId.current += 1;
            setDepositConsumptionModal(false);
            setSelectedMonthsForDeposit([]);
            setSelectedPaymentForDeposit(null);
            setSelectedRentals([]);
            setUseDeposit(false);
            setCustomDepositAmount('');
            setDepositAmountMode('full');
          }}>
            Cancel
          </Button>,
          <Button
            key="consume"
            type="primary"
            icon={<MoneyCollectOutlined />}
            loading={processingPayment}
            disabled={
              selectedMonthsForDeposit.length === 0
              || selectedRentals.length === 0
              || !isDepositAmountValid
            }
            onClick={async () => {
              if (selectedMonthsForDeposit.length === 0) {
                message.error('Please select at least one month with a deposit.');
                return;
              }
              if (selectedRentals.length === 0) {
                message.error('Please select at least one stall to apply deposit to');
                return;
              }
              if (!isDepositAmountValid) {
                message.error('Enter an amount greater than zero that does not exceed the available deposit.');
                return;
              }

              setProcessingPayment(true);
              try {
                const totalAmountToConsume = depositAmountCents / 100;
                const baseAmountCents = Math.floor(depositAmountCents / selectedRentals.length);
                const remainderCents = depositAmountCents % selectedRentals.length;
                const amounts = selectedRentals.map((rentalId, index) => (
                  baseAmountCents + (index < remainderCents ? 1 : 0)
                ) / 100);
                const paymentData = {
                  rental_ids: selectedRentals,
                  amounts,
                  payment_types: selectedRentals.map(() => 'partial'),
                  source_months: selectedMonthsForDeposit.map(month => ({
                    deposit_month: month.monthIndex,
                    deposit_year: dayjs().year(),
                  })),
                  consume_deposit: true,
                  custom_amount: totalAmountToConsume,
                };

                const response = await api.post(`/vendor-payments/consume-deposit/${selectedVendor.id}`, paymentData);

                if (response.data.success) {
                  const amountConsumed = Number(response.data.total_amount_consumed ?? totalAmountToConsume);
                  const remainingDeposit = Number(response.data.remaining_deposit ?? 0);
                  const appliedMonthTotals = new Map();
                  (Array.isArray(response.data.applied_months) ? response.data.applied_months : [])
                    .forEach(allocation => {
                      const month = `${allocation.month} ${allocation.year}`;
                      appliedMonthTotals.set(
                        month,
                        (appliedMonthTotals.get(month) || 0) + (Number(allocation.amount) || 0)
                      );
                    });
                  const monthOrder = [
                    'January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December',
                  ];
                  const appliedMonthSummary = Array.from(appliedMonthTotals.entries())
                    .sort(([left], [right]) => {
                      const [leftMonth, leftYear] = left.split(' ');
                      const [rightMonth, rightYear] = right.split(' ');
                      return Number(leftYear) - Number(rightYear)
                        || monthOrder.indexOf(leftMonth) - monthOrder.indexOf(rightMonth);
                    })
                    .map(([month, amount]) => `${month} (${fmtMoney(amount)})`)
                    .join(', ');
                  message.success(
                    `Applied ${fmtMoney(amountConsumed)} to ${appliedMonthSummary || 'outstanding rent months'}. Remaining deposit: ${fmtMoney(remainingDeposit)}.`
                  );
                  
                  // Reset form and close modal
                  setDepositConsumptionModal(false);
                  setSelectedMonthsForDeposit([]);
                  setSelectedPaymentForDeposit(null);
                  setUseDeposit(false);
                  setSelectedRentals([]);
                  setCustomDepositAmount('');
                  setDepositAmountMode('full');
                  
                  // Force refresh with a small delay to ensure backend has updated
                  setTimeout(() => {
                    fetchVendors({ showLoading: false });
                  }, 500);
                } else {
                  message.error('Failed to consume deposit');
                }
              } catch (error) {
                console.error('Deposit consumption error:', error);
                message.error(error.response?.data?.message || 'Failed to consume deposit');
              } finally {
                setProcessingPayment(false);
              }
            }}
          >
            Consume Deposit
          </Button>
        ]}
        width={800}
        centered
        closeIcon={<CloseOutlined />}
        styles={{
          mask: {
            backgroundColor: 'rgba(20, 33, 61, 0.58)',
            backdropFilter: 'blur(6px)',
          },
        }}
        className="vendor-modal deposit-consumption-modal"
      >
        {selectedVendor && (
          <div className="deposit-consumption-content">
            <div className="deposit-summary-card">
              <div className="deposit-summary-copy">
                <span className="deposit-summary-icon"><MoneyCollectOutlined /></span>
                <div>
                  <Text className="deposit-summary-label">Total available deposit</Text>
                  <Text type="secondary">Across all months with a remaining credit</Text>
                </div>
              </div>
              <Text className="deposit-summary-total">
                {depositMonthlyBreakdownLoading ? 'Loading...' : fmtMoney(getAnalysisTotalDepositAmount())}
              </Text>
            </div>

            {depositMonthlyBreakdownLoading ? (
              <Alert
                message="Loading monthly deposits"
                description="Retrieving the monthly balances shown in Vendor Analysis."
                type="info"
                showIcon
              />
            ) : depositMonthlyBreakdownError ? (
              <Alert
                message="Unable to load monthly deposits"
                description={depositMonthlyBreakdownError}
                type="error"
                showIcon
              />
            ) : getAvailableMonthsForDeposit().length === 0 ? (
              <Alert
                message="No available deposit"
                description="This vendor has no deposit balance to apply to a payment."
                type="info"
                showIcon
              />
            ) : (
              <>
                <section className="deposit-form-section">
                  <div className="deposit-section-heading">
                    <span className="deposit-step">1</span>
                    <div>
                      <Text strong>Choose deposit months</Text>
                      <Text type="secondary">Select one or more months in {dayjs().year()} with available credit.</Text>
                    </div>
                  </div>
                  <Select
                    className="deposit-month-select"
                    mode="multiple"
                    placeholder="Select months"
                    value={selectedMonthsForDeposit.map(month => month.monthIndex)}
                    onChange={(monthIndexes) => {
                      const availableMonths = getAvailableMonthsForDeposit();
                      setSelectedMonthsForDeposit(availableMonths.filter(month => (
                        monthIndexes.includes(month.monthIndex)
                      )));
                      setCustomDepositAmount('');
                      setDepositAmountMode('full');
                    }}
                  >
                    {getAvailableMonthsForDeposit().map(month => (
                      <Option key={month.monthIndex} value={month.monthIndex}>
                        <span className="deposit-month-option">
                          <span>{month.month} {dayjs().year()}</span>
                          <Text strong>{fmtMoney(month.totalDeposit)}</Text>
                        </span>
                      </Option>
                    ))}
                  </Select>

                </section>

                {selectedMonthsForDeposit.length > 0 && (
                  <>
                    <section className="deposit-form-section">
                      <div className="deposit-section-heading">
                        <span className="deposit-step">2</span>
                        <div>
                          <Text strong>Available deposit by month</Text>
                          <Text type="secondary">The deposit is the vendor's monthly credit, pooled across its stalls.</Text>
                        </div>
                      </div>
                      <div className="deposit-source-selection">
                        {selectedMonthsForDeposit.map(month => (
                          <div className="deposit-source-month-card" key={month.monthIndex}>
                            <div className="deposit-source-month-name">
                              <CalendarOutlined />
                              <Text strong>{month.month} {dayjs().year()}</Text>
                            </div>
                            <div className="deposit-source-month-available">
                              <Text type="secondary">Available deposit</Text>
                              <Text strong>{fmtMoney(month.totalDeposit)}</Text>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="deposit-selected-source-summary">
                        <Text type="secondary">Selected deposit total</Text>
                        <Text strong>{fmtMoney(selectedDepositSourceAmountCents / 100)}</Text>
                      </div>
                    </section>

                    <section className="deposit-form-section">
                      <div className="deposit-section-heading">
                        <span className="deposit-step">3</span>
                        <div>
                          <Text strong>Set amount to consume</Text>
                          <Text type="secondary">The amount cannot exceed the total available deposit for the selected months.</Text>
                        </div>
                      </div>
                      <Radio.Group
                        className="deposit-amount-options"
                        value={depositAmountMode}
                        onChange={(event) => {
                          setDepositAmountMode(event.target.value);
                          if (event.target.value === 'custom') setCustomDepositAmount('');
                        }}
                      >
                        <Radio value="full">Use full deposit</Radio>
                        <Radio value="custom">Enter a custom amount</Radio>
                      </Radio.Group>
                      {depositAmountMode === 'custom' && (
                        <InputNumber
                          className="deposit-custom-amount"
                          aria-label="Custom deposit amount"
                          placeholder="Enter amount"
                          prefix="₱"
                          min={0.01}
                          max={selectedDepositSourceAmountCents / 100}
                          precision={2}
                          value={customDepositAmount === '' ? null : Number(customDepositAmount)}
                          onChange={(value) => setCustomDepositAmount(value === null ? '' : String(value))}
                        />
                      )}
                      {depositAmountMode === 'custom' && customDepositAmount !== '' && !isDepositAmountValid && (
                        <Text type="danger" className="deposit-field-error">
                          Enter an amount up to {fmtMoney(selectedDepositSourceAmountCents / 100)}.
                        </Text>
                      )}
                    </section>

                    <section className="deposit-form-section">
                      <div className="deposit-section-heading">
                        <span className="deposit-step">4</span>
                        <div>
                          <Text strong>Apply deposit to stalls</Text>
                          <Text type="secondary">Choose stalls with balances. The deposit pays the oldest outstanding months first and skips the payment month.</Text>
                        </div>
                      </div>
                      <div className="deposit-stall-heading">
                        <Text strong>Target stalls</Text>
                        <Text type="secondary">{selectedRentals.length} selected</Text>
                      </div>
                      <div className="deposit-stall-list">
                        {(selectedVendor.rentals || []).map(rental => {
                          const disabled = rental.is_unoccupied || isStallAlreadyPaidWithAdvance(rental);
                          return (
                            <div
                              key={rental.rental_id}
                              className={`deposit-stall-item${selectedRentals.includes(rental.rental_id) ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
                            >
                              <Checkbox
                                className="deposit-stall-checkbox"
                                checked={selectedRentals.includes(rental.rental_id)}
                                disabled={disabled}
                                onChange={(event) => handleRentalSelection(rental.rental_id, event.target.checked)}
                              >
                                <span className="deposit-stall-copy">
                                  <span className="deposit-stall-primary">
                                    <span className="deposit-stall-number">
                                      Stall {rental.stall_number || '—'}
                                    </span>
                                    <Text strong>{rental.section_name || 'Section unavailable'}</Text>
                                  </span>
                                  <Text type="secondary">
                                    {rental.is_monthly
                                      ? `Monthly rate ${fmtMoney(rental.monthly_rent)}`
                                      : `Daily rent ${fmtMoney(rental.daily_rent)}`}
                                    {Number(rental.remaining_balance) > 0
                                      ? ` · Balance ${fmtMoney(rental.remaining_balance)}`
                                      : ''}
                                  </Text>
                                </span>
                              </Checkbox>
                              {Number(rental.remaining_balance) > 0 && (
                                <Tag color="gold">Balance due</Tag>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <div className="deposit-payment-summary">
                      <div>
                        <Text type="secondary">Payment allocation</Text>
                        <Text strong>{selectedRentals.length} {selectedRentals.length === 1 ? 'stall' : 'stalls'}</Text>
                      </div>
                      <div>
                        <Text type="secondary">Deposit to apply</Text>
                        <Text strong>{fmtMoney(depositAmountCents / 100)}</Text>
                      </div>
                      <div>
                        <Text type="secondary">Remaining in selected sources</Text>
                        <Text strong>
                          {fmtMoney(Math.max(0, availableDepositCents - depositAmountCents) / 100)}
                        </Text>
                      </div>
                    </div>
                    <Alert
                      message="Deposit is allocated to the oldest outstanding rent months before the payment month. Any amount beyond those balances remains as deposit."
                      type="info"
                      showIcon
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal
        title="Deposit Consumption Report"
        open={depositReportVisible}
        onCancel={() => setDepositReportVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDepositReportVisible(false)}>
            Close
          </Button>,
        ]}
        width={1100}
        centered
        className="vendor-modal"
      >
        <Table
          rowKey="id"
          loading={depositReportLoading}
          dataSource={depositReportRows}
          pagination={{
            ...depositReportPagination,
            showSizeChanger: false,
            showTotal: total => `Total ${total} consumptions`,
            onChange: (page, pageSize) => loadDepositConsumptionReport(page, pageSize),
          }}
          locale={{ emptyText: 'No deposit consumptions have been recorded.' }}
          columns={[
            {
              title: 'Processed / payment date',
              dataIndex: 'created_at',
              key: 'created_at',
              width: 150,
              render: (value, record) => (
                <div className="deposit-report-date">
                  <Text strong>{value ? dayjs(value).format('MMM D, YYYY h:mm A') : '—'}</Text>
                  {record.new_values?.payment_date && (
                    <Text type="secondary">
                      Payment date: {dayjs(record.new_values.payment_date).format('MMM D, YYYY')}
                    </Text>
                  )}
                </div>
              ),
            },
            {
              title: 'Vendor',
              key: 'vendor',
              width: 140,
              render: (_, record) => record.new_values?.vendor_name || '—',
            },
            {
              title: 'Source deposits',
              key: 'sources',
              width: 200,
              render: (_, record) => {
                const sourceMonths = Array.isArray(record.new_values?.source_months)
                  ? record.new_values.source_months
                  : [];
                const monthLabels = sourceMonths
                  .map(source => `${source.month} ${source.year}`)
                  .join(' · ');

                return (
                  <div className="deposit-report-summary-cell">
                    <Text strong>
                      {sourceMonths.length} source {sourceMonths.length === 1 ? 'month' : 'months'}
                    </Text>
                    <Text
                      type="secondary"
                      ellipsis={{ tooltip: monthLabels || 'No source deposit information' }}
                    >
                      {monthLabels || 'No source deposit information'}
                    </Text>
                  </div>
                );
              },
            },
            {
              title: 'Applied to',
              key: 'applied_months',
              width: 220,
              render: (_, record) => {
                const appliedGroups = getDepositConsumptionAppliedGroups(record);
                const monthLabels = appliedGroups
                  .map(group => `${group.month} ${group.year}`)
                  .join(' · ');

                return (
                  <div className="deposit-report-summary-cell">
                    <Text strong>
                      {appliedGroups.length} applied {appliedGroups.length === 1 ? 'month' : 'months'}
                    </Text>
                    <Text
                      type="secondary"
                      ellipsis={{ tooltip: monthLabels || 'Month allocation details unavailable' }}
                    >
                      {monthLabels || 'Month allocation details unavailable'}
                    </Text>
                  </div>
                );
              },
            },
            {
              title: 'Total consumed',
              key: 'total_amount',
              width: 120,
              render: (_, record) => (
                <Tag color="cyan" className="deposit-report-total">
                  {fmtMoney(record.new_values?.total_amount || 0)}
                </Tag>
              ),
            },
            {
              title: 'Details',
              key: 'details',
              width: 140,
              render: (_, record) => (
                <Button
                  type="primary"
                  ghost
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => setSelectedDepositConsumption(record)}
                >
                  View details
                </Button>
              ),
            },
          ]}
        />
      </Modal>

      <Modal
        title="Deposit Consumption Details"
        open={Boolean(selectedDepositConsumption)}
        onCancel={() => setSelectedDepositConsumption(null)}
        footer={[
          <Button key="close-details" onClick={() => setSelectedDepositConsumption(null)}>
            Close
          </Button>,
        ]}
        width={960}
        centered
        className="vendor-modal deposit-consumption-detail-modal"
      >
        {selectedDepositConsumption && (
          <>
            <div className="deposit-consumption-detail-header">
              <div>
                <Text type="secondary">Vendor</Text>
                <Title level={4}>{selectedDepositValues.vendor_name || 'Unknown vendor'}</Title>
              </div>
              <div className="deposit-consumption-detail-total">
                <Text type="secondary">Total consumed</Text>
                <Text strong>{fmtMoney(selectedDepositValues.total_amount || 0)}</Text>
              </div>
            </div>

            <div className="deposit-consumption-detail-meta">
              <div>
                <Text type="secondary">Payment date</Text>
                <Text strong>
                  {selectedDepositValues.payment_date
                    ? dayjs(selectedDepositValues.payment_date).format('MMM D, YYYY')
                    : '—'}
                </Text>
              </div>
              <div>
                <Text type="secondary">Processed at</Text>
                <Text strong>
                  {selectedDepositConsumption.created_at
                    ? dayjs(selectedDepositConsumption.created_at).format('MMM D, YYYY h:mm A')
                    : '—'}
                </Text>
              </div>
              <div>
                <Text type="secondary">Source months</Text>
                <Text strong>{selectedDepositSourceMonths.length}</Text>
              </div>
            </div>

            <Row gutter={[16, 16]}>
              <Col xs={24} lg={12}>
                <Card
                  size="small"
                  title="Source deposits"
                  className="deposit-consumption-detail-card"
                >
                  {selectedDepositSourceMonths.length > 0 ? (
                    <div className="deposit-consumption-detail-list">
                      {selectedDepositSourceMonths.map((source, index) => (
                        <div
                          className="deposit-report-period"
                          key={`${source.year}-${source.month}-${index}`}
                        >
                          <div className="deposit-report-period-heading">
                            <Text strong>{source.month} {source.year}</Text>
                            <Tag color="green">{fmtMoney(source.amount || 0)}</Tag>
                          </div>
                          <div className="deposit-report-line-list">
                            {(source.sources || []).map((item, sourceIndex) => (
                              <div
                                className="deposit-report-line"
                                key={`${item.rental_id}-${sourceIndex}`}
                              >
                                <Text type="secondary">
                                  {item.section_name || 'Section'} · Stall {item.stall_number || '—'}
                                </Text>
                                <Text>{fmtMoney(item.amount || 0)}</Text>
                              </div>
                            ))}
                            {!(source.sources || []).length && (
                              <Text type="secondary">Stall-level source details unavailable</Text>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Text type="secondary">No source deposit details were recorded.</Text>
                  )}
                </Card>
              </Col>

              <Col xs={24} lg={12}>
                <Card
                  size="small"
                  title="Applied to outstanding balances"
                  className="deposit-consumption-detail-card"
                >
                  {selectedDepositAppliedGroups.length > 0 ? (
                    <div className="deposit-consumption-detail-list">
                      {selectedDepositAppliedGroups.map(group => (
                        <div
                          className="deposit-report-period"
                          key={`${group.year}-${group.month}`}
                        >
                          <div className="deposit-report-period-heading">
                            <Text strong>{group.month} {group.year}</Text>
                            <Tag color="blue">{fmtMoney(group.amount)}</Tag>
                          </div>
                          <div className="deposit-report-line-list">
                            {group.items.map((item, index) => (
                              <div
                                className="deposit-report-line"
                                key={`${item.rental_id}-${index}`}
                              >
                                <Text type="secondary">
                                  {item.section_name || 'Section'} · Stall {item.stall_number || '—'}
                                </Text>
                                <Text>{fmtMoney(item.amount || 0)}</Text>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : selectedDepositAppliedTo.length > 0 ? (
                    <div className="deposit-consumption-detail-list">
                      <Text type="secondary">
                        Month-by-month allocation details are unavailable for this record.
                      </Text>
                      {selectedDepositAppliedTo.map((item, index) => (
                        <div className="deposit-report-period" key={`${item.rental_id}-${index}`}>
                          <div className="deposit-report-line-list">
                            <div className="deposit-report-line">
                              <Text type="secondary">
                                {item.section_name || 'Section'} · Stall {item.stall_number || '—'}
                              </Text>
                              <Text>{fmtMoney(item.amount || 0)}</Text>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Text type="secondary">No applied balance details were recorded.</Text>
                  )}
                </Card>
              </Col>
            </Row>
          </>
        )}
      </Modal>

      <style>{`
        .vendor-row-with-balance {
          background-color: #fff2f0;
          border-left: 4px solid #ff4d4f;
        }
        .vendor-row-no-balance {
          background-color: #f6ffed;
          border-left: 4px solid #52c41a;
        }
        .vendor-row-with-balance:hover,
        .vendor-row-no-balance:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          transition: all 0.3s ease;
        }
      `}</style>
    </div>
  );
};

export default VendorPaymentManagement;
