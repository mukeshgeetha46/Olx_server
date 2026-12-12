
pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    environment {
        IMAGE_NAME = 'ghcr.io/mukeshgeetha46/quicksell-server'
        K8S_NAMESPACE = 'default'
        DEPLOYMENT_NAME = 'quicksell-server'
        CONTAINER_NAME = 'quicksell-server'
        KUBECONFIG = '/etc/jenkins/k3s/backend-kubeconfig.yaml'
        HEALTH_URL = 'https://30081-agq3wmlxjknaupwlvz7a3rzqk4.instabox.tech/health'
    }

    stages {

        // Stage 1: Checkout source code
        stage('Checkout') {
            steps {
                deleteDir()
                checkout scm

                script {
                    def commit = sh(
                        script: 'git rev-parse --short=12 HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${commit}-${env.BUILD_NUMBER}"
                    env.FULL_IMAGE = "${env.IMAGE_NAME}:${env.IMAGE_TAG}"
                }

                echo "Building image: ${env.FULL_IMAGE}"
            }
        }

        // Stage 2: Validate JavaScript syntax
        stage('Code Validation') {
            steps {
                sh '''
                    docker run --rm \
                        -v "$PWD:/app:ro" \
                        -w /app \
                        node:22-bookworm-slim \
                        sh -ec 'find src -type f -name "*.js" -print0 | xargs -0 -r -n 1 node --check'

                    echo "Code validation successful"
                '''
            }
        }

        // Stage 3: Build Docker image
        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build --pull -t "$FULL_IMAGE" .

                    echo "Docker image build successful"
                '''
            }
        }

        // Stage 4: Push Docker image to GHCR
        stage('Push to GHCR') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'ghcr-credentials',
                        usernameVariable: 'GHCR_USER',
                        passwordVariable: 'GHCR_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export DOCKER_CONFIG=$(mktemp -d)
                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT

                        printf '%s' "$GHCR_TOKEN" | \
                            docker login ghcr.io \
                            -u "$GHCR_USER" \
                            --password-stdin

                        docker push "$FULL_IMAGE"

                        echo "Docker image pushed successfully"
                    '''
                }
            }
        }

        // Stage 5: Verify Kubernetes authentication
        stage('Test Kubernetes Access') {
            steps {
                sh '''
                    kubectl get deployment "$DEPLOYMENT_NAME" \
                        -n "$K8S_NAMESPACE"

                    kubectl auth can-i patch \
                        deployment/"$DEPLOYMENT_NAME" \
                        -n "$K8S_NAMESPACE"

                    kubectl auth can-i create jobs \
                        -n "$K8S_NAMESPACE"

                    echo "Kubernetes authentication successful"
                '''
            }
        }

        // Stage 6: Execute database migrations
        stage('Database Migration') {
            steps {
                sh '''
                    JOB_NAME=$(kubectl set image \
                        -f k8s/migration-job.yaml \
                        migration="$FULL_IMAGE" \
                        --local -o yaml | \
                        kubectl create -f - \
                        -n "$K8S_NAMESPACE" \
                        -o jsonpath='{.metadata.name}')

                    test -n "$JOB_NAME"

                    echo "Migration Job: $JOB_NAME"

                    if ! kubectl wait \
                        --for=condition=complete \
                        job/"$JOB_NAME" \
                        -n "$K8S_NAMESPACE" \
                        --timeout=330s; then

                        kubectl describe job "$JOB_NAME" \
                            -n "$K8S_NAMESPACE" || true

                        kubectl logs job/"$JOB_NAME" \
                            -n "$K8S_NAMESPACE" || true

                        echo "Database migration failed"
                        exit 1
                    fi

                    kubectl logs job/"$JOB_NAME" \
                        -n "$K8S_NAMESPACE"

                    echo "Database migration successful"
                '''
            }
        }

        // Stage 7: Deploy backend to Kubernetes
        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    echo "Deploying $FULL_IMAGE"

                    kubectl set image \
                        deployment/"$DEPLOYMENT_NAME" \
                        "$CONTAINER_NAME=$FULL_IMAGE" \
                        -n "$K8S_NAMESPACE"

                    kubectl rollout status \
                        deployment/"$DEPLOYMENT_NAME" \
                        -n "$K8S_NAMESPACE" \
                        --timeout=180s

                    echo "Kubernetes deployment successful"
                '''
            }
        }

        // Stage 8: Verify backend health
        stage('Health Check') {
            steps {
                sh '''
                    curl --fail --silent --show-error \
                        --retry 5 \
                        --retry-delay 5 \
                        --connect-timeout 10 \
                        --max-time 20 \
                        "$HEALTH_URL"

                    echo
                    echo "Backend health check successful"
                '''
            }
        }
    }

    post {

        success {
            echo "Backend CI/CD pipeline completed successfully"
            echo "Deployed image: ${env.FULL_IMAGE}"
        }

        failure {
            echo "Pipeline failed. Check the failed stage logs."
        }

        always {
            sh '''
                if [ -n "${FULL_IMAGE:-}" ]; then
                    docker image rm "$FULL_IMAGE" || true
                fi
            '''
        }
    }
}

