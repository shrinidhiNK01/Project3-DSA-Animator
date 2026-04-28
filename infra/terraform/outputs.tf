output "ec2_public_ip" {
  value = aws_instance.platform.public_ip
}

output "s3_bucket_name" {
  value = aws_s3_bucket.project_files.bucket
}

output "dynamodb_users_table" {
  value = aws_dynamodb_table.users.name
}

output "dynamodb_projects_table" {
  value = aws_dynamodb_table.projects.name
}

output "dynamodb_runs_table" {
  value = aws_dynamodb_table.runs.name
}
