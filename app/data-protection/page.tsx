import DownloadPdfButton from "@/components/download-pdf-button";

export default function DataProtectionPage() {
  return (
    <main className="container" style={{ padding: "2rem 1rem", maxWidth: 820 }}>
      <div className="legal-doc" style={{ background: "#fff", color: "#111", padding: "2rem", borderRadius: 12, boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
      <h1>Data protection policy</h1>
      <p><strong>Effective Date:</strong> December 17, 2026</p>
      <p><strong>Last Updated:</strong> December 17, 2026</p>
      <p>This Data Protection Policy details Entry&apos;s (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) legal frameworks, technical and organizational security measures, and formal procedures for handling personal data in accordance with applicable data protection laws, including the EU General Data Protection Regulation (GDPR), the Kenya Data Protection Act, 2019 (KDPA), the UK GDPR, and other relevant global regulations.</p>

      <h2>1. Roles &amp; Governance</h2>
      <p>1.1. Data Controller: For user account, billing, and website analytics data, Entry acts as the Data Controller determining the purposes and means of processing.</p>
      <p>1.2. Data Processor: Where business customers upload third-party personal data into Entry workspaces, the customer acts as the Data Controller and Entry acts as the Data Processor under our Data Processing Addendum (DPA).</p>
      <p>1.3. Data Protection Officer (DPO): We have appointed a Data Protection Officer to oversee compliance with this policy and applicable laws. You can contact our DPO directly at dpo@entry.app.</p>

      <h2>2. Principles of Data Processing</h2>
      <p>All personal data processed by Entry adheres to the following core principles: lawfulness, fairness, and transparency; purpose limitation; data minimization; accuracy; storage limitation; and integrity and confidentiality.</p>

      <h2>3. Lawful Bases for Processing</h2>
      <p>We rely on the following lawful bases: account creation, login, and core app delivery (performance of a contract); tax records, invoicing, and fraud compliance (legal obligation); app analytics, security monitoring, and bug fixing (legitimate interests); marketing newsletters and optional analytics cookies (explicit consent, withdrawable at any time).</p>

      <h2>4. Technical &amp; Organizational Security Measures</h2>
      <p>We implement industry-standard safeguards: encryption in transit using TLS 1.2 / 1.3; encryption at rest for databases, file storage, and backups using AES-256; role-based access control, least privilege, and multi-factor authentication for internal administrative access; passwords stored salted and hashed with strong adaptive algorithms; and regular dependency audits, automated security scanning, and periodic code reviews.</p>

      <h2>5. International Data Transfers</h2>
      <p>Your personal data may be stored and processed in servers located outside your country of residence. Whenever we transfer personal data across borders, we ensure an adequate level of protection using legally recognized safeguards, including Standard Contractual Clauses (SCCs) approved by the European Commission or relevant local supervisory authority, and Adequacy Decisions where applicable.</p>

      <h2>6. Data Subject Rights &amp; Request Procedures</h2>
      <p>You have the right to access, rectify, erase, restrict processing of, receive in portable format, or object to processing of your personal data, and to withdraw consent at any time. To exercise any right, email dpo@entry.app. We will verify your identity and respond to all valid requests within 30 calendar days (or sooner where required by local law).</p>

      <h2>7. Data Breach Notification Protocol</h2>
      <p>In the event of a confirmed personal data breach that poses a risk to the rights and freedoms of individuals, we will notify the relevant data protection authority within 72 hours of becoming aware of the breach where required by law, and notify affected users without undue delay via email or in-app notice.</p>

      <h2>8. Complaints &amp; Supervisory Authorities</h2>
      <p>If you believe our processing of your personal data violates applicable data protection laws, please contact our DPO first at dpo@entry.app so we can resolve the issue. You also have the right to lodge a formal complaint with your local supervisory authority, such as the Office of the Data Protection Commissioner (ODPC) in Kenya, the ICO in the UK, or your national EU Data Protection Authority.</p>
      <DownloadPdfButton />
      </div>
    </main>
  );
}
