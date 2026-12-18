import React, { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Radio,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShopOutlined,
  AppstoreOutlined,
} from "@ant-design/icons";
import api from "../Api";
import "./StaffVendorOtherPaymentReport.css";

const { Text, Title } = Typography;

const paymentTypes = [
  { value: "certification", label: "Certification" },
  { value: "stall_rights", label: "Stall rights" },
  { value: "space_right", label: "Space rights" },
  { value: "dst", label: "Documentary stamp tax" },
];

const rightsPaymentTypes = ["stall_rights", "space_right"];

const paymentTypePresentation = {
  certification: { icon: <SafetyCertificateOutlined />, color: "#158078" },
  stall_rights: { icon: <ShopOutlined />, color: "#b26722" },
  space_right: { icon: <AppstoreOutlined />, color: "#386e9b" },
  dst: { icon: <FileTextOutlined />, color: "#77619a" },
};

const formatCurrency = (amount) => new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
}).format(Number(amount) || 0);

const isEligibleForPaymentType = (vendor, type) => (
  !rightsPaymentTypes.includes(type)
  || vendor.eligible_payment_types?.includes(type)
);

const StaffVendorOtherPaymentReport = () => {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [paymentType, setPaymentType] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [editingVendor, setEditingVendor] = useState(null);
  const [editingPayments, setEditingPayments] = useState([]);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentForm] = Form.useForm();

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/vendor-other-payments/report", { params: { year } });
      setReport(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load vendor payment status.");
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const getVendorPayments = (vendor) => paymentTypes.flatMap((type) => {
    const payment = vendor.payments?.[type.value];
    return payment ? [{ ...payment, payment_type: type.value, payment_label: type.label }] : [];
  });

  const openEditPayments = (vendor, payments) => {
    setEditingVendor(vendor);
    setEditingPayments(payments);
    paymentForm.resetFields();
    paymentForm.setFieldsValue({
      payments: payments.map((payment) => ({
        amount: Number(payment.amount),
        or_number: payment.or_number || "",
        payment_date: dayjs(payment.payment_date),
      })),
    });
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (values) => {
    setSavingPayment(true);
    try {
      await api.put(
        `/vendor-other-payments/staff/vendor-payments/vendors/${editingVendor.id}/${year}`,
        {
          payments: editingPayments.map((payment, index) => ({
            id: payment.id,
            amount: Number(values.payments[index].amount),
            or_number: values.payments[index].or_number,
            payment_date: values.payments[index].payment_date.format("YYYY-MM-DD"),
          })),
        },
      );
      message.success("Vendor payments updated successfully.");
      setPaymentModalOpen(false);
      await fetchReport();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to update these payments.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayments = async (vendor, payments) => {
    setSavingPayment(true);
    try {
      await api.delete(
        `/vendor-other-payments/staff/vendor-payments/vendors/${vendor.id}/${year}`,
        { data: { payment_ids: payments.map((payment) => payment.id) } },
      );
      message.success("Vendor payments deleted successfully.");
      await fetchReport();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to delete these payments.");
    } finally {
      setSavingPayment(false);
    }
  };

  const getPaymentFormLabel = (payment) => (
    <span className="vendor-payment-report-edit-payment-heading">
      <span aria-hidden="true">{paymentTypePresentation[payment.payment_type].icon}</span>
      {payment.payment_label}
    </span>
  );

  const vendors = report?.vendors || [];
  const totalVendors = report?.summary?.vendor_count || 0;
  const paymentCounts = report?.summary?.payment_counts || {};
  const eligibleVendorCounts = report?.summary?.eligible_vendor_counts || {};
  const paidVendorCount = report?.summary?.paid_vendor_count || 0;
  const unpaidVendorCount = Math.max(0, totalVendors - paidVendorCount);

  const filteredVendors = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();

    return vendors.filter((vendor) => {
      const paidTypes = paymentTypes
        .filter((type) => (
          isEligibleForPaymentType(vendor, type.value)
          && vendor.payments?.[type.value]
        ))
        .map((type) => type.value);
      const paidInSelectedType = paymentType === "all"
        ? paidTypes.length > 0
        : Boolean(vendor.payments?.[paymentType]);
      const selectedTypeIsApplicable = paymentType === "all"
        || isEligibleForPaymentType(vendor, paymentType);
      const matchesStatus = paymentStatus === "all"
        || (selectedTypeIsApplicable && paymentStatus === "paid" && paidInSelectedType)
        || (selectedTypeIsApplicable && paymentStatus === "unpaid" && !paidInSelectedType);
      const searchValues = [vendor.name, vendor.id, vendor.status];
      const matchesSearch = !query
        || searchValues.some((value) => String(value || "").toLocaleLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [paymentStatus, paymentType, searchText, vendors]);

  const columns = [
    {
      title: "VENDOR",
      dataIndex: "name",
      key: "vendor",
      fixed: "left",
      width: 220,
      render: (name, vendor) => (
        <div className="vendor-payment-report-vendor">
          <Text strong>{name || "Unknown vendor"}</Text>
          <Text type="secondary">ID {vendor.id} · {vendor.status || "No status"}</Text>
        </div>
      ),
    },
    ...paymentTypes.map((type) => ({
      title: type.label.toLocaleUpperCase(),
      dataIndex: ["payments", type.value],
      key: type.value,
      width: 200,
      render: (payment, vendor) => {
        if (!isEligibleForPaymentType(vendor, type.value)) {
          return <Tag>Not applicable</Tag>;
        }

        return payment ? (
          <div className="vendor-payment-report-paid-cell">
            <Tag color="success" icon={<CheckCircleOutlined />}>Paid</Tag>
            <strong>{formatCurrency(payment.amount)}</strong>
            <Text type="secondary">{dayjs(payment.payment_date).format("MMM D, YYYY")}</Text>
            {payment.or_number && <Text type="secondary">OR {payment.or_number}</Text>}
          </div>
        ) : (
          <Tag className="vendor-payment-report-unpaid-tag" icon={<ClockCircleOutlined />}>Not paid</Tag>
        );
      },
    })),
    {
      title: "ACTIONS",
      key: "actions",
      fixed: "right",
      width: 125,
      render: (_, vendor) => {
        const payments = getVendorPayments(vendor);
        if (!payments.length) {
          return <Text type="secondary">—</Text>;
        }

        return (
          <Space size={2} className="vendor-payment-report-row-actions">
            <Tooltip title={`Edit all ${payments.length} paid fees`}>
              <Button
                type="text"
                icon={<EditOutlined />}
                aria-label={`Edit all payments for ${vendor.name || "vendor"}`}
                onClick={() => openEditPayments(vendor, payments)}
                disabled={savingPayment}
              />
            </Tooltip>
            <Tooltip title={`Delete all ${payments.length} paid fees`}>
              <Popconfirm
                title={`Delete all ${payments.length} paid fees for ${vendor.name || "this vendor"}?`}
                description={`This will permanently delete the displayed ${year} payments.`}
                okText="Delete all"
                cancelText="Cancel"
                okButtonProps={{ danger: true, loading: savingPayment }}
                placement="topRight"
                onConfirm={() => handleDeletePayments(vendor, payments)}
              >
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={`Delete all payments for ${vendor.name || "vendor"}`}
                  disabled={savingPayment}
                />
              </Popconfirm>
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="staff-vendor-payment-report">
      <header className="vendor-payment-report-heading">
        <div>
          <span className="vendor-payment-report-eyebrow">REPORTS / ANNUAL COLLECTIONS</span>
          <Title level={2}>Vendor payment status</Title>
          <Text type="secondary">See which vendors have paid each annual fee and review their receipt details.</Text>
        </div>
        <div className="vendor-payment-report-year-picker">
          <Text>Payment year</Text>
          <Select
            aria-label="Payment year"
            value={year}
            onChange={setYear}
            options={Array.from({ length: Math.min(10, currentYear - 1899) }, (_, index) => ({
              value: currentYear - index,
              label: String(currentYear - index),
            }))}
          />
          <Button icon={<ReloadOutlined />} onClick={fetchReport} loading={loading} aria-label="Refresh report" />
        </div>
      </header>

      {error && (
        <Alert
          className="vendor-payment-report-error"
          type="error"
          showIcon
          message="Report unavailable"
          description={error}
          action={<Button size="small" onClick={fetchReport}>Try again</Button>}
        />
      )}

      <Spin spinning={loading}>
        <section className="vendor-payment-report-summary" aria-label={`${year} annual payment summary`}>
          <div className="vendor-payment-report-summary-heading">
            <div>
              <span>ANNUAL COVERAGE</span>
              <strong>{year}</strong>
            </div>
            <Text type="secondary">Paid vendor count by fee type; rights fees count eligible vendors only</Text>
          </div>
          {paymentTypes.map((type) => {
            const paidCount = Number(paymentCounts[type.value] || 0);
            const eligibleCount = Number(eligibleVendorCounts[type.value] ?? totalVendors);
            const unpaidCount = Math.max(0, eligibleCount - paidCount);
            const percentPaid = eligibleCount ? Math.round((paidCount / eligibleCount) * 100) : 0;
            return (
              <div
                className={`vendor-payment-report-stat vendor-payment-report-stat-${type.value}`}
                key={type.value}
                style={{ "--report-accent": paymentTypePresentation[type.value].color }}
              >
                <div className="vendor-payment-report-stat-heading">
                  <span className="vendor-payment-report-stat-icon" aria-hidden="true">
                    {paymentTypePresentation[type.value].icon}
                  </span>
                  <Text type="secondary">{type.label}</Text>
                </div>
                <div className="vendor-payment-report-stat-value">
                  <strong>{paidCount}</strong>
                  <span>of {eligibleCount} vendors paid</span>
                </div>
                <Progress
                  className="vendor-payment-report-progress"
                  percent={percentPaid}
                  showInfo={false}
                  strokeColor={paymentTypePresentation[type.value].color}
                  trailColor="#e9eef0"
                  size="small"
                />
                <div className="vendor-payment-report-stat-foot">
                  <span>{percentPaid}% collected</span>
                  <span>{unpaidCount} unpaid</span>
                </div>
              </div>
            );
          })}
        </section>

        <section className="vendor-payment-report-table-section">
          <div className="vendor-payment-report-table-heading">
            <div>
              <Title level={4}>Vendor breakdown</Title>
              <Text type="secondary">
                {paidVendorCount} of {totalVendors} vendors have at least one applicable fee paid in {year}; {unpaidVendorCount} have no applicable fees paid.
              </Text>
            </div>
            <span className="vendor-payment-report-result-count">
              <strong>{filteredVendors.length}</strong> {filteredVendors.length === 1 ? "vendor" : "vendors"} shown
            </span>
          </div>

          <div className="vendor-payment-report-filters">
            <label className="vendor-payment-report-search">
              <span>Find vendor</span>
              <Input
                allowClear
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                prefix={<SearchOutlined />}
                placeholder="Search by name or ID"
                aria-label="Search vendor name or ID"
              />
            </label>
            <label className="vendor-payment-report-filter-control">
              <span>Fee type</span>
              <Select
                aria-label="Filter by payment type"
                value={paymentType}
                onChange={(value) => setPaymentType(value)}
                options={[
                  { value: "all", label: "All fee types" },
                  ...paymentTypes,
                ]}
              />
            </label>
            <div className="vendor-payment-report-filter-control vendor-payment-report-status-filter">
              <span>Payment status</span>
              <Radio.Group
                aria-label="Filter vendor payment status"
                value={paymentStatus}
                optionType="button"
                buttonStyle="solid"
                onChange={(event) => setPaymentStatus(event.target.value)}
                options={[
                  { value: "all", label: "All" },
                  { value: "paid", label: "Paid" },
                  { value: "unpaid", label: "Not paid" },
                ]}
              />
            </div>
          </div>
          <Text className="vendor-payment-report-filter-note" type="secondary">
            {paymentType === "all"
              ? "With all fee types selected, Paid means at least one applicable fee is paid; Not paid means no applicable fees are paid."
              : rightsPaymentTypes.includes(paymentType)
                ? `Paid status applies to ${paymentTypes.find((type) => type.value === paymentType)?.label} for vendors with matching rentals.`
                : `Paid status applies to ${paymentTypes.find((type) => type.value === paymentType)?.label}.`}
          </Text>

          <Table
            className="vendor-payment-report-table"
            rowKey="id"
            columns={columns}
            dataSource={filteredVendors}
            pagination={{ pageSize: 12, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 1145 }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No vendors match these filters." /> }}
          />
        </section>
      </Spin>

      <Modal
        title={`Edit payments for ${editingVendor?.name || "vendor"}`}
        open={paymentModalOpen}
        onCancel={() => setPaymentModalOpen(false)}
        onOk={() => paymentForm.submit()}
        okText={`Save ${editingPayments.length} payments`}
        cancelText="Cancel"
        confirmLoading={savingPayment}
        width={680}
        destroyOnClose
      >
        <Form form={paymentForm} layout="vertical" onFinish={handleSavePayment}>
          {editingPayments.map((payment, index) => (
            <section className="vendor-payment-report-edit-payment" key={payment.id}>
              {getPaymentFormLabel(payment)}
              <div className="vendor-payment-report-edit-payment-fields">
                <Form.Item
                  label="Amount"
                  name={["payments", index, "amount"]}
                  rules={[{ required: true, message: "Enter the payment amount." }]}
                >
                  <InputNumber min={0.01} max={9999999999.99} precision={2} style={{ width: "100%" }} />
                </Form.Item>
                <Form.Item
                  label="OR number"
                  name={["payments", index, "or_number"]}
                  rules={[
                    { required: true, whitespace: true, message: "Enter the OR number." },
                    { max: 100, message: "OR number must be 100 characters or fewer." },
                  ]}
                >
                  <Input maxLength={100} />
                </Form.Item>
                <Form.Item
                  label="Payment date"
                  name={["payments", index, "payment_date"]}
                  rules={[{ required: true, message: "Select the payment date." }]}
                >
                  <DatePicker
                    format="MMM D, YYYY"
                    disabledDate={(date) => date && date.isAfter(dayjs().endOf("day"))}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </div>
            </section>
          ))}
        </Form>
      </Modal>
    </div>
  );
};

export default StaffVendorOtherPaymentReport;