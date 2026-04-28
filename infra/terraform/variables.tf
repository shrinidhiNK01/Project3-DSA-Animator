variable "aws_region" {
  type        = string
  description = "AWS region"
  default     = "ap-south-1"
}

variable "project_name" {
  type        = string
  description = "Project name prefix"
  default     = "codeverse"
}

variable "instance_type" {
  type        = string
  description = "EC2 instance type"
  default     = "t3.micro"
}

variable "ami_id" {
  type        = string
  description = "AMI for EC2 deployment. If left empty, latest Ubuntu 22.04 will be used."
  default     = ""
}

variable "ssh_cidr" {
  type        = string
  description = "CIDR block for SSH access"
  default     = "0.0.0.0/0"
}

variable "github_repo_url" {
  type        = string
  description = "GitHub repository URL to clone on the EC2 instance"
  default     = "https://github.com/shrinidhiNK01/Project3-DSA-Animator.git"
}
