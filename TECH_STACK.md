# Next-Gen AWS Tech Expansion

This project is now aligned to FastAPI + AWS core services. For a "crazy robust" expansion path, add the following in order:

1. **Amazon ECR + EC2 Auto Scaling Group**
   - Build/push API images to ECR
   - Blue/green rollout through ASG + Launch Templates

2. **Application Load Balancer + AWS WAF**
   - TLS termination, routing, DDoS and bot mitigation

3. **CloudFront + S3 static acceleration**
   - Low-latency delivery for assets and generated visualization snapshots

4. **SQS + EventBridge async orchestration**
   - Move run execution to queue-based workers
   - EventBridge fanout for audit and analytics

5. **OpenTelemetry + AWS X-Ray + CloudWatch**
   - Full distributed tracing and error heatmaps

6. **Secrets Manager + KMS**
   - Remove plain env secrets and encrypt sensitive credentials

7. **EKS migration path**
   - Move from single EC2 to Kubernetes once traffic increases
