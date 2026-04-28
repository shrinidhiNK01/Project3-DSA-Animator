resource "aws_vpc" "main" {
  cidr_block           = "10.30.0.0/16"
  enable_dns_hostnames = true
  tags = {
    Name = "${var.project_name}-vpc"
  }
}

resource "aws_subnet" "public_a" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.30.1.0/24"
  availability_zone       = "${var.aws_region}a"
  map_public_ip_on_launch = true
  tags = {
    Name = "${var.project_name}-public-a"
  }
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
  tags = {
    Name = "${var.project_name}-igw"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }
}

resource "aws_route_table_association" "public_assoc" {
  subnet_id      = aws_subnet.public_a.id
  route_table_id = aws_route_table.public.id
}

resource "aws_security_group" "ec2_sg" {
  name        = "${var.project_name}-ec2-sg"
  description = "EC2 SG for CodeVerse platform"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_cidr]
  }

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_s3_bucket" "project_files" {
  bucket = "${var.project_name}-project-files-${data.aws_caller_identity.current.account_id}"
}

resource "aws_dynamodb_table" "users" {
  name         = "${var.project_name}-users"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "email"

  attribute {
    name = "email"
    type = "S"
  }
}

resource "aws_dynamodb_table" "projects" {
  name         = "${var.project_name}-projects"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table" "runs" {
  name         = "${var.project_name}-runs"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"
  range_key    = "user_id"

  attribute {
    name = "id"
    type = "S"
  }

  attribute {
    name = "user_id"
    type = "S"
  }
}

resource "aws_iam_role" "ec2_role" {
  name = "${var.project_name}-ec2-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ec2.amazonaws.com"
      }
    }]
  })
}

resource "aws_iam_role_policy" "ec2_policy" {
  role = aws_iam_role.ec2_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["dynamodb:*"]
        Resource = [aws_dynamodb_table.users.arn, aws_dynamodb_table.projects.arn, aws_dynamodb_table.runs.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["s3:*"]
        Resource = [aws_s3_bucket.project_files.arn, "${aws_s3_bucket.project_files.arn}/*"]
      }
    ]
  })
}

resource "aws_iam_instance_profile" "ec2_profile" {
  name = "${var.project_name}-ec2-profile"
  role = aws_iam_role.ec2_role.name
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "aws_instance" "platform" {
  ami                         = var.ami_id != "" ? var.ami_id : data.aws_ami.ubuntu.id
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public_a.id
  vpc_security_group_ids      = [aws_security_group.ec2_sg.id]
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.ec2_profile.name
  user_data = <<-EOF
              #!/bin/bash
              # Install dependencies
              apt-get update -y
              apt-get install -y docker.io git docker-compose-v2
              systemctl enable docker
              systemctl start docker
              
              # Clone repository
              cd /home/ubuntu
              git clone ${var.github_repo_url} project
              
              # Start the backend services
              cd project/backend
              # Set dummy aws creds since the EC2 IAM role handles actual auth
              echo "APP_ENV=production" > ./services/platform-api/.env
              echo "JWT_SECRET=1674a0699443fcb16a4196d72a69715f73860e0ef3ddb49ea150fd3fff8e501f" >> ./services/platform-api/.env
              echo "JWT_EXPIRE_MINUTES=30" >> ./services/platform-api/.env
              echo "AWS_REGION=${var.aws_region}" >> ./services/platform-api/.env
              echo "DDB_USERS_TABLE=${var.project_name}-users" >> ./services/platform-api/.env
              echo "DDB_PROJECTS_TABLE=${var.project_name}-projects" >> ./services/platform-api/.env
              echo "DDB_RUNS_TABLE=${var.project_name}-runs" >> ./services/platform-api/.env
              echo "S3_BUCKET=${var.project_name}-project-files-${data.aws_caller_identity.current.account_id}" >> ./services/platform-api/.env
              echo "REDIS_URL=redis://redis:6379" >> ./services/platform-api/.env
              echo "RUNTIME_ENGINE_URL=http://runtime-engine:9000" >> ./services/platform-api/.env
              
              docker compose -f docker-compose.yml up -d --build
              EOF
  tags = {
    Name = "${var.project_name}-platform-ec2"
  }
}

data "aws_caller_identity" "current" {}
