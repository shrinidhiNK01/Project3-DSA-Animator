pipeline {
  agent any

  environment {
    IMAGE_NAME = "codeverse-platform-api"
    TERRAFORM_DIR = "infra/terraform"
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Python Lint and Test') {
      steps {
        sh '''
          python3 -m venv .venv
          . .venv/bin/activate
          pip install -r services/platform-api/requirements.txt
          python -m compileall services/platform-api/app
        '''
      }
    }

    stage('Docker Build') {
      steps {
        sh 'docker build -t ${IMAGE_NAME}:latest services/platform-api'
      }
    }

    stage('Terraform Validate') {
      steps {
        dir("${TERRAFORM_DIR}") {
          sh '''
            terraform init -backend=false
            terraform validate
          '''
        }
      }
    }
  }

  post {
    always {
      cleanWs()
    }
  }
}
